import { randomUUID } from 'node:crypto'
import {
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, dirname, isAbsolute, resolve } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'
import { AgentService } from '../agent/agentService'
import { BLANK_SOURCE, BLANK_UIDR } from '../agent/blankProject'
import {
  createModelAdapterFromEnvironment,
  type ModelAdapter,
} from '../agent/modelAdapter'
import { currentSnapshot, ProjectRepository } from '../agent/projectRepository'
import {
  applyTransaction,
  getApprovedOperations,
  isUIDRDocument,
  OperationApplicationError,
  ScopeValidationError,
  TransactionApplicationError,
  type AtomicDesignOperation,
  type DesignIntent,
  type DesignTransaction,
  type DesignTransactionStatus,
  type JsonValue,
  type UIDRDocument,
} from '../domain'
import {
  PatcherError,
  patchJsxSource,
  type ChangedRange,
  type LocalPatchOperation,
} from '../patcher'
import {
  createAgentProjectArchive,
  createExportProjectArchive,
  projectExportFilename,
} from './exportProject'
import { AgentApiRouter } from './agentApi'

const DEFAULT_UIDR_PATH = 'src/preview/uidr.json'
const DEFAULT_SOURCE_PATH = 'src/preview/GeneratedPage.tsx'
const DEFAULT_PREVIEW_CSS_PATH = 'src/preview/preview.css'
const DEFAULT_SESSION_DATA_PATH = '.copperplate-data/sessions'
const MAX_BODY_BYTES = 1_000_000

export interface CopperplateM0PluginOptions {
  /** UIDR JSON path, absolute or relative to Vite's root. */
  uidrPath?: string
  /** Generated TSX path, absolute or relative to Vite's root. */
  sourcePath?: string
  /** Alias for sourcePath. */
  generatedPagePath?: string
  /** Optional immutable reset seed; defaults to the UIDR captured at startup. */
  seedUidrPath?: string
  /** Optional immutable reset seed; defaults to the source captured at startup. */
  seedSourcePath?: string
  /** CSS included with the exported standalone preview project. */
  previewCssPath?: string
  /** Local, gitignored storage for Agent sessions and version snapshots. */
  sessionDataPath?: string
  /** Injectable model adapter used by tests and alternate providers. */
  modelAdapter?: ModelAdapter
  apiPrefix?: string
}

export interface PatchApiRequest {
  id?: string
  baseVersion?: string
  intent?: DesignIntent
  prompt?: string
  scope?: string[]
  restatement?: string
  operations?: LocalPatchOperation[]
  acceptance?: string[]
  status?: DesignTransactionStatus
  approval?: DesignTransaction['approval']
  transaction?: DesignTransaction
}

export interface PatchApiResponse {
  ok: true
  uidr: UIDRDocument
  version: string
  changes: ChangedRange[]
  transaction: DesignTransaction
  changedNodeIds: string[]
}

export interface UidrApiResponse {
  ok: true
  uidr: UIDRDocument
  version: string
  changes: []
}

export interface ResetApiResponse extends UidrApiResponse {
  reset: true
}

export interface PatchApiServiceOptions {
  uidrPath: string
  sourcePath: string
  seedUidrPath?: string
  seedSourcePath?: string
  previewCssPath?: string
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/**
 * File-backed M0 service. Mutations are serialized so two transactions that
 * read the same base revision cannot both commit.
 */
export class PatchApiService {
  readonly options: PatchApiServiceOptions
  private initialUidrSource?: string
  private initialGeneratedSource?: string
  private initialization?: Promise<void>
  private mutationQueue: Promise<void> = Promise.resolve()

  constructor(options: PatchApiServiceOptions) {
    this.options = options
  }

  initialize(): Promise<void> {
    this.initialization ??= this.captureInitialState()
    return this.initialization
  }

  async getUidr(): Promise<UidrApiResponse> {
    await this.initialize()
    return this.exclusive(async () => {
      const uidr = await readUidr(this.options.uidrPath)
      return {
        ok: true,
        uidr,
        version: uidr.revision,
        changes: [],
      }
    })
  }

  async applyPatch(input: unknown): Promise<PatchApiResponse> {
    await this.initialize()
    return this.exclusive(async () => {
      const [uidrSource, generatedSource] = await Promise.all([
        readFile(this.options.uidrPath, 'utf8'),
        readFile(this.options.sourcePath, 'utf8'),
      ])
      const uidr = parseUidr(uidrSource, this.options.uidrPath)
      const transaction = normalizeTransaction(input)

      if (transaction.baseVersion !== uidr.revision) {
        throw new ApiError(
          409,
          'BASE_VERSION_MISMATCH',
          `Patch read ${transaction.baseVersion}, but current UIDR is ${uidr.revision}.`,
          {
            baseVersion: transaction.baseVersion,
            currentVersion: uidr.revision,
          },
        )
      }

      // UIDR is authoritative: calculate and validate its next state first.
      const applied = applyTransaction(uidr, transaction)
      const approvedOperations = getApprovedOperations(transaction)

      // Stage the source edit before either file is committed. The commit order
      // remains UIDR first, then generated source, with UIDR rollback on error.
      const patch = patchJsxSource(generatedSource, {
        scope: transaction.scope,
        operations: approvedOperations,
      })
      const nextUidrSource = `${JSON.stringify(applied.uidr, null, 2)}\n`

      await atomicWrite(this.options.uidrPath, nextUidrSource)
      try {
        await atomicWrite(this.options.sourcePath, patch.code)
      } catch (error) {
        await atomicWrite(this.options.uidrPath, uidrSource)
        throw error
      }

      return {
        ok: true,
        uidr: applied.uidr,
        version: applied.uidr.revision,
        changes: patch.changedRanges,
        transaction: applied.transaction,
        changedNodeIds: applied.changedNodeIds,
      }
    })
  }

  async reset(): Promise<ResetApiResponse> {
    await this.initialize()
    return this.exclusive(async () => {
      if (
        this.initialUidrSource === undefined ||
        this.initialGeneratedSource === undefined
      ) {
        throw new ApiError(
          500,
          'RESET_NOT_READY',
          'The reset baseline was not captured.',
        )
      }

      const currentUidrSource = await readFile(this.options.uidrPath, 'utf8')
      await atomicWrite(this.options.uidrPath, this.initialUidrSource)
      try {
        await atomicWrite(this.options.sourcePath, this.initialGeneratedSource)
      } catch (error) {
        await atomicWrite(this.options.uidrPath, currentUidrSource)
        throw error
      }

      const uidr = parseUidr(this.initialUidrSource, this.options.uidrPath)
      return {
        ok: true,
        reset: true,
        uidr,
        version: uidr.revision,
        changes: [],
      }
    })
  }

  async exportProject(): Promise<Buffer> {
    await this.initialize()
    return this.exclusive(async () => {
      const [uidrSource, generatedSource, cssSource] = await Promise.all([
        readFile(this.options.uidrPath, 'utf8'),
        readFile(this.options.sourcePath, 'utf8'),
        this.options.previewCssPath
          ? readFile(this.options.previewCssPath, 'utf8')
          : Promise.resolve(''),
      ])
      parseUidr(uidrSource, this.options.uidrPath)
      return createExportProjectArchive({ uidrSource, generatedSource, cssSource })
    })
  }

  private async captureInitialState(): Promise<void> {
    const [uidrSource, generatedSource] = await Promise.all([
      readFile(this.options.seedUidrPath ?? this.options.uidrPath, 'utf8'),
      readFile(this.options.seedSourcePath ?? this.options.sourcePath, 'utf8'),
    ])
    parseUidr(uidrSource, this.options.seedUidrPath ?? this.options.uidrPath)
    this.initialUidrSource = uidrSource
    this.initialGeneratedSource = generatedSource
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.mutationQueue.then(task, task)
    this.mutationQueue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }
}

export function copperplateM0Plugin(
  options: CopperplateM0PluginOptions = {},
): Plugin {
  let service: PatchApiService | undefined
  let agentApi: AgentApiRouter | undefined
  const apiPrefix = normalizeApiPrefix(options.apiPrefix ?? '/api')

  return {
    name: 'copperplate-m0-api',
    apply: 'serve',
    async configResolved(config: ResolvedConfig) {
      const sourcePath =
        options.sourcePath ?? options.generatedPagePath ?? DEFAULT_SOURCE_PATH
      service = new PatchApiService({
        uidrPath: resolveFromRoot(config.root, options.uidrPath ?? DEFAULT_UIDR_PATH),
        sourcePath: resolveFromRoot(config.root, sourcePath),
        seedUidrPath: options.seedUidrPath
          ? resolveFromRoot(config.root, options.seedUidrPath)
          : undefined,
        seedSourcePath: options.seedSourcePath
          ? resolveFromRoot(config.root, options.seedSourcePath)
          : undefined,
        previewCssPath: resolveFromRoot(
          config.root,
          options.previewCssPath ?? DEFAULT_PREVIEW_CSS_PATH,
        ),
      })
      await service.initialize()

      const repository = new ProjectRepository({
        dataDirectory: resolveFromRoot(
          config.root,
          options.sessionDataPath ?? DEFAULT_SESSION_DATA_PATH,
        ),
        uidrPath: service.options.uidrPath,
        sourcePath: service.options.sourcePath,
        blankUidr: BLANK_UIDR,
        blankSource: BLANK_SOURCE,
      })
      await repository.initialize()
      const modelAdapter: ModelAdapter = options.modelAdapter ?? {
        plan(input) {
          return createModelAdapterFromEnvironment().plan(input)
        },
      }
      const agentService = new AgentService(repository, modelAdapter)
      agentApi = new AgentApiRouter(agentService, async (sessionId) => {
        const project = currentSnapshot(await repository.getSession(sessionId))
        if (!project) return null
        const [rendererSource, rendererCssSource, pageSpecTypeSource] = await Promise.all([
          readFile(resolve(config.root, 'src/preview/PageRenderer.tsx'), 'utf8'),
          readFile(resolve(config.root, 'src/preview/agent-page.css'), 'utf8'),
          readFile(resolve(config.root, 'src/agent/pageSpec.ts'), 'utf8'),
        ])
        return {
          filename: projectExportFilename(project.spec.title),
          archive: createAgentProjectArchive({
            title: project.spec.title,
            pageSpecSource: `${JSON.stringify(project.spec, null, 2)}\n`,
            uidrSource: `${JSON.stringify(project.uidr, null, 2)}\n`,
            generatedSource: project.source,
            rendererSource,
            rendererCssSource,
            pageSpecTypeSource,
          }),
        }
      })
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (!service) {
          next()
          return
        }

        const pathname = request.url
          ? new URL(request.url, 'http://copperplate.local').pathname
          : ''

        if (!pathname.startsWith(`${apiPrefix}/`)) {
          next()
          return
        }

        if (request.method === 'OPTIONS') {
          response.statusCode = 204
          response.end()
          return
        }

        try {
          if (agentApi && (await agentApi.handle(request, response, pathname, apiPrefix))) {
            return
          }

          if (pathname === `${apiPrefix}/uidr`) {
            assertMethod(request, 'GET')
            sendJson(response, 200, await service.getUidr())
            return
          }

          if (pathname === `${apiPrefix}/patch`) {
            assertMethod(request, 'POST')
            const body = await readJsonBody(request)
            sendJson(response, 200, await service.applyPatch(body))
            return
          }

          if (pathname === `${apiPrefix}/reset`) {
            assertMethod(request, 'POST')
            await consumeOptionalBody(request)
            sendJson(response, 200, await service.reset())
            return
          }

          if (pathname === `${apiPrefix}/export`) {
            assertMethod(request, 'GET')
            sendArchive(response, await service.exportProject())
            return
          }

          next()
        } catch (error) {
          sendApiError(response, error)
        }
      })
    },
  }
}

function normalizeTransaction(input: unknown): DesignTransaction {
  if (!isRecord(input)) {
    throw new ApiError(400, 'INVALID_REQUEST', 'Patch body must be a JSON object.')
  }

  const candidate = isRecord(input.transaction) ? input.transaction : input
  const baseVersion = candidate.baseVersion
  const scope = candidate.scope
  const operations = candidate.operations

  if (typeof baseVersion !== 'string' || baseVersion.length === 0) {
    throw new ApiError(
      400,
      'INVALID_REQUEST',
      'baseVersion must be a non-empty string.',
    )
  }
  if (
    !Array.isArray(scope) ||
    scope.length === 0 ||
    !scope.every((entry) => typeof entry === 'string' && entry.length > 0)
  ) {
    throw new ApiError(
      400,
      'INVALID_REQUEST',
      'scope must contain at least one UIDR node id.',
    )
  }
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new ApiError(
      400,
      'INVALID_REQUEST',
      'operations must contain at least one patch operation.',
    )
  }

  const normalizedOperations = operations.map(normalizeOperation)
  const intent = normalizeIntent(candidate.intent)
  const status = normalizeStatus(candidate.status)

  return {
    id:
      typeof candidate.id === 'string' && candidate.id.length > 0
        ? candidate.id
        : `tx_${randomUUID()}`,
    baseVersion,
    intent,
    prompt: typeof candidate.prompt === 'string' ? candidate.prompt : '',
    scope: [...scope],
    restatement:
      typeof candidate.restatement === 'string' ? candidate.restatement : '',
    operations: normalizedOperations,
    acceptance: Array.isArray(candidate.acceptance)
      ? candidate.acceptance.filter(
          (entry): entry is string => typeof entry === 'string',
        )
      : ['scope_only'],
    status,
    approval: normalizeApproval(candidate.approval),
  }
}

function normalizeOperation(value: unknown, index: number): AtomicDesignOperation {
  if (!isRecord(value)) {
    throw new ApiError(
      400,
      'INVALID_OPERATION',
      `Operation ${index} must be an object.`,
    )
  }
  if (typeof value.target !== 'string' || value.target.length === 0) {
    throw new ApiError(
      400,
      'INVALID_OPERATION',
      `Operation ${index} needs a target UIDR id.`,
    )
  }

  const base = {
    id: typeof value.id === 'string' ? value.id : undefined,
    target: value.target,
  }

  switch (value.op) {
    case 'set_text':
      if (typeof value.value !== 'string') {
        throw invalidOperationValue(index, 'set_text value must be a string.')
      }
      return {
        ...base,
        op: 'set_text',
        path: typeof value.path === 'string' ? value.path : undefined,
        value: value.value,
      }
    case 'set_class':
      if (typeof value.value !== 'string') {
        throw invalidOperationValue(index, 'set_class value must be a string.')
      }
      return { ...base, op: 'set_class', value: value.value }
    case 'set_prop':
      if (typeof value.name !== 'string' || !isJsonValue(value.value)) {
        throw invalidOperationValue(
          index,
          'set_prop needs a name and a JSON-compatible value.',
        )
      }
      return {
        ...base,
        op: 'set_prop',
        name: value.name,
        value: value.value,
      }
    default:
      throw new ApiError(
        400,
        'INVALID_OPERATION',
        `Operation ${index} has unsupported op "${String(value.op)}".`,
      )
  }
}

function invalidOperationValue(index: number, message: string): ApiError {
  return new ApiError(400, 'INVALID_OPERATION', `Operation ${index}: ${message}`)
}

function normalizeIntent(value: unknown): DesignIntent {
  return value === 'reduce_crowding' ||
    value === 'increase_emphasis' ||
    value === 'change_copy' ||
    value === 'custom'
    ? value
    : 'custom'
}

function normalizeStatus(value: unknown): DesignTransactionStatus {
  if (value === undefined) return 'approved'
  if (value === 'approved' || value === 'partially_approved') return value
  throw new ApiError(
    400,
    'INVALID_STATUS',
    'The development patch endpoint only executes approved transactions.',
  )
}

function normalizeApproval(value: unknown): DesignTransaction['approval'] {
  if (!isRecord(value)) return undefined
  if (
    !Array.isArray(value.approvedOperationIds) ||
    !value.approvedOperationIds.every((entry) => typeof entry === 'string') ||
    !Array.isArray(value.rejectedOperationIds) ||
    !value.rejectedOperationIds.every((entry) => typeof entry === 'string')
  ) {
    throw new ApiError(
      400,
      'INVALID_APPROVAL',
      'approval must list approvedOperationIds and rejectedOperationIds.',
    )
  }

  return {
    approvedOperationIds: [...value.approvedOperationIds],
    rejectedOperationIds: [...value.rejectedOperationIds],
  }
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return typeof value !== 'number' || Number.isFinite(value)
  }
  if (Array.isArray(value)) return value.every(isJsonValue)
  if (!isRecord(value)) return false
  return Object.entries(value).every(
    ([key, child]) =>
      key !== '__proto__' &&
      key !== 'prototype' &&
      key !== 'constructor' &&
      isJsonValue(child),
  )
}

function parseUidr(source: string, filePath: string): UIDRDocument {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch (error) {
    throw new ApiError(
      500,
      'INVALID_UIDR_FILE',
      `Could not parse UIDR JSON at ${filePath}.`,
      error instanceof Error ? error.message : undefined,
    )
  }

  if (!isUIDRDocument(value)) {
    throw new ApiError(
      500,
      'INVALID_UIDR_FILE',
      `UIDR at ${filePath} does not match schema v0.1.`,
    )
  }
  return value
}

async function readUidr(filePath: string): Promise<UIDRDocument> {
  return parseUidr(await readFile(filePath, 'utf8'), filePath)
}

async function atomicWrite(filePath: string, contents: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const temporaryPath = resolve(
    dirname(filePath),
    `.${basename(filePath)}.${process.pid}.${randomUUID()}.tmp`,
  )

  try {
    await writeFile(temporaryPath, contents, 'utf8')
    await rename(temporaryPath, filePath)
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined)
    throw error
  }
}

function resolveFromRoot(root: string, path: string): string {
  return isAbsolute(path) ? path : resolve(root, path)
}

function normalizeApiPrefix(prefix: string): string {
  const withSlash = prefix.startsWith('/') ? prefix : `/${prefix}`
  return withSlash.replace(/\/+$/u, '') || '/api'
}

function assertMethod(request: IncomingMessage, expected: string): void {
  if (request.method !== expected) {
    throw new ApiError(
      405,
      'METHOD_NOT_ALLOWED',
      `Use ${expected} for this endpoint.`,
    )
  }
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const source = await readBody(request)
  if (source.trim().length === 0) {
    throw new ApiError(400, 'INVALID_JSON', 'Request body cannot be empty.')
  }

  try {
    return JSON.parse(source)
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON.')
  }
}

async function consumeOptionalBody(request: IncomingMessage): Promise<void> {
  await readBody(request)
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let byteLength = 0

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    byteLength += buffer.byteLength
    if (byteLength > MAX_BODY_BYTES) {
      throw new ApiError(
        413,
        'BODY_TOO_LARGE',
        `Request body exceeds ${MAX_BODY_BYTES} bytes.`,
      )
    }
    chunks.push(buffer)
  }

  return Buffer.concat(chunks).toString('utf8')
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(`${JSON.stringify(body)}\n`)
}

function sendArchive(response: ServerResponse, archive: Buffer): void {
  response.statusCode = 200
  response.setHeader('Content-Type', 'application/zip')
  response.setHeader('Content-Disposition', 'attachment; filename="morrow-coffee-source.zip"')
  response.setHeader('Content-Length', String(archive.length))
  response.setHeader('Cache-Control', 'no-store')
  response.end(archive)
}

function sendApiError(response: ServerResponse, error: unknown): void {
  const normalized = normalizeApiError(error)
  sendJson(response, normalized.status, {
    ok: false,
    error: normalized.message,
    code: normalized.code,
    details: normalized.details,
  })
}

function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (error instanceof PatcherError) {
    const status = error.code === 'SCOPE_VIOLATION' ? 403 : 422
    return new ApiError(status, error.code, error.message, error.details)
  }

  if (error instanceof ScopeValidationError) {
    return new ApiError(403, 'SCOPE_VIOLATION', error.message, error.result)
  }

  if (error instanceof TransactionApplicationError) {
    const status = error.code === 'STALE_BASE_VERSION' ? 409 : 422
    return new ApiError(status, error.code, error.message)
  }

  if (error instanceof OperationApplicationError) {
    return new ApiError(422, error.code, error.message, error.operation)
  }

  return new ApiError(
    500,
    'INTERNAL_ERROR',
    error instanceof Error ? error.message : 'Unknown server error.',
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}
