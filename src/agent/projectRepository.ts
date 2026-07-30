import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import type { UIDRDocument } from '../domain'
import type { AgentPlan } from './modelAdapter'
import type { PageSpec, PageSpecOperation } from './pageSpec'

export interface StoredAgentMessage {
  id: string
  role: 'user' | 'assistant' | 'error'
  text: string
  createdAt: string
}

export interface PageSpecTransaction {
  id: string
  baseVersion: string | null
  prompt: string
  scope: string[]
  operations: PageSpecOperation[]
  acceptance: ['valid_page_spec', 'valid_uidr', 'valid_react', 'desktop_no_overflow']
  status: 'applied'
}

export interface ProjectSnapshot {
  version: string
  createdAt: string
  summary: string
  spec: PageSpec
  uidr: UIDRDocument
  source: string
  transaction: PageSpecTransaction
}

export interface PendingConfirmation {
  plan: Extract<AgentPlan, { tool: 'create_page' }>
  prompt: string
  createdAt: string
}

export interface ProjectSession {
  id: string
  createdAt: string
  updatedAt: string
  messages: StoredAgentMessage[]
  currentVersion: string | null
  versions: ProjectSnapshot[]
  pendingConfirmation?: PendingConfirmation
}

export interface ProjectRepositoryOptions {
  dataDirectory: string
  uidrPath: string
  sourcePath: string
  blankUidr?: UIDRDocument
  blankSource?: string
  maxVersions?: number
}

export interface CommitProjectInput {
  expectedVersion: string | null
  snapshot: ProjectSnapshot
}

export class SessionNotFoundError extends Error {
  constructor(readonly sessionId: string) {
    super('This design session could not be found.')
    this.name = 'SessionNotFoundError'
  }
}

export class ProjectVersionError extends Error {
  constructor(readonly expected: string | null, readonly current: string | null) {
    super('The project changed before this update could be applied.')
    this.name = 'ProjectVersionError'
  }
}

export class ProjectRepository {
  private mutationQueue: Promise<void> = Promise.resolve()
  private readonly maxVersions: number

  constructor(readonly options: ProjectRepositoryOptions) {
    this.maxVersions = options.maxVersions ?? 20
  }

  async initialize() {
    await mkdir(this.options.dataDirectory, { recursive: true })
  }

  async createSession(): Promise<ProjectSession> {
    await this.initialize()
    return this.exclusive(async () => {
      const now = new Date().toISOString()
      const session: ProjectSession = {
        id: `session_${randomUUID()}`,
        createdAt: now,
        updatedAt: now,
        messages: [
          {
            id: `message_${randomUUID()}`,
            role: 'assistant',
            text: 'What would you like to change on the page?',
            createdAt: now,
          },
        ],
        currentVersion: null,
        versions: [],
      }
      if (this.options.blankUidr && this.options.blankSource !== undefined) {
        await this.publishFiles(this.options.blankUidr, this.options.blankSource)
      }
      await this.writeSession(session)
      return structuredClone(session)
    })
  }

  async getSession(sessionId: string, publish = false): Promise<ProjectSession> {
    await this.initialize()
    const session = await this.readSession(sessionId)
    if (publish) {
      const project = currentSnapshot(session)
      if (project) {
        await this.publishSnapshot(project)
      } else if (this.options.blankUidr && this.options.blankSource !== undefined) {
        await this.publishFiles(this.options.blankUidr, this.options.blankSource)
      }
    }
    return structuredClone(session)
  }

  async appendMessage(
    sessionId: string,
    message: Omit<StoredAgentMessage, 'id' | 'createdAt'> & Partial<Pick<StoredAgentMessage, 'id' | 'createdAt'>>,
  ) {
    return this.updateSession(sessionId, (session) => {
      const next: StoredAgentMessage = {
        id: message.id ?? `message_${randomUUID()}`,
        role: message.role,
        text: message.text,
        createdAt: message.createdAt ?? new Date().toISOString(),
      }
      session.messages.push(next)
      return next
    })
  }

  async setPendingConfirmation(sessionId: string, pending?: PendingConfirmation) {
    await this.updateSession(sessionId, (session) => {
      session.pendingConfirmation = pending
    })
  }

  async commitProject(sessionId: string, input: CommitProjectInput): Promise<ProjectSession> {
    await this.initialize()
    return this.exclusive(async () => {
      const session = await this.readSession(sessionId)
      if (session.currentVersion !== input.expectedVersion) {
        throw new ProjectVersionError(input.expectedVersion, session.currentVersion)
      }

      const [previousUidr, previousSource] = await Promise.all([
        readFile(this.options.uidrPath, 'utf8'),
        readFile(this.options.sourcePath, 'utf8'),
      ])
      const nextUidr = `${JSON.stringify(input.snapshot.uidr, null, 2)}\n`

      await atomicWrite(this.options.uidrPath, nextUidr)
      try {
        await atomicWrite(this.options.sourcePath, input.snapshot.source)
      } catch (error) {
        await atomicWrite(this.options.uidrPath, previousUidr)
        throw error
      }

      const previousSession = JSON.stringify(session)
      try {
        session.versions.push(input.snapshot)
        if (session.versions.length > this.maxVersions) {
          session.versions.splice(0, session.versions.length - this.maxVersions)
        }
        session.currentVersion = input.snapshot.version
        session.pendingConfirmation = undefined
        session.updatedAt = new Date().toISOString()
        await this.writeSession(session)
      } catch (error) {
        await Promise.all([
          atomicWrite(this.options.uidrPath, previousUidr),
          atomicWrite(this.options.sourcePath, previousSource),
          atomicWrite(this.sessionPath(session.id), `${previousSession}\n`),
        ])
        throw error
      }

      return structuredClone(session)
    })
  }

  async restorePreviousVersion(sessionId: string): Promise<ProjectSession> {
    await this.initialize()
    return this.exclusive(async () => {
      const session = await this.readSession(sessionId)
      const currentIndex = session.versions.findIndex(
        (snapshot) => snapshot.version === session.currentVersion,
      )
      if (currentIndex <= 0) throw new Error('There is no earlier version to restore.')
      const target = session.versions[currentIndex - 1]

      const [previousUidr, previousSource] = await Promise.all([
        readFile(this.options.uidrPath, 'utf8'),
        readFile(this.options.sourcePath, 'utf8'),
      ])
      await atomicWrite(this.options.uidrPath, `${JSON.stringify(target.uidr, null, 2)}\n`)
      try {
        await atomicWrite(this.options.sourcePath, target.source)
      } catch (error) {
        await atomicWrite(this.options.uidrPath, previousUidr)
        throw error
      }

      const previousVersion = session.currentVersion
      try {
        session.currentVersion = target.version
        session.pendingConfirmation = undefined
        session.updatedAt = new Date().toISOString()
        await this.writeSession(session)
      } catch (error) {
        await Promise.all([
          atomicWrite(this.options.uidrPath, previousUidr),
          atomicWrite(this.options.sourcePath, previousSource),
        ])
        session.currentVersion = previousVersion
        throw error
      }
      return structuredClone(session)
    })
  }

  async selectionPaths(sessionId: string, nodeIds: readonly string[]) {
    const session = await this.getSession(sessionId)
    const project = currentSnapshot(session)
    if (!project) return []
    return nodeIds
      .map((nodeId) => project.uidr.nodes[nodeId]?.source?.pageSpecPath)
      .filter((path): path is string => typeof path === 'string')
  }

  async listSessionIds() {
    await this.initialize()
    const entries = await readdir(this.options.dataDirectory, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => entry.name.slice(0, -5))
  }

  private async updateSession<T>(sessionId: string, mutate: (session: ProjectSession) => T) {
    await this.initialize()
    return this.exclusive(async () => {
      const session = await this.readSession(sessionId)
      const result = mutate(session)
      session.updatedAt = new Date().toISOString()
      await this.writeSession(session)
      return result
    })
  }

  private async readSession(sessionId: string): Promise<ProjectSession> {
    try {
      const source = await readFile(this.sessionPath(sessionId), 'utf8')
      return JSON.parse(source) as ProjectSession
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') throw new SessionNotFoundError(sessionId)
      throw error
    }
  }

  private writeSession(session: ProjectSession) {
    return atomicWrite(this.sessionPath(session.id), `${JSON.stringify(session, null, 2)}\n`)
  }

  private sessionPath(sessionId: string) {
    if (!/^session_[a-f0-9-]+$/u.test(sessionId)) throw new SessionNotFoundError(sessionId)
    return resolve(this.options.dataDirectory, `${sessionId}.json`)
  }

  private async publishSnapshot(snapshot: ProjectSnapshot) {
    await this.publishFiles(snapshot.uidr, snapshot.source)
  }

  private async publishFiles(uidr: UIDRDocument, source: string) {
    const [previousUidr, previousSource] = await Promise.all([
      readFile(this.options.uidrPath, 'utf8'),
      readFile(this.options.sourcePath, 'utf8'),
    ])
    await atomicWrite(this.options.uidrPath, `${JSON.stringify(uidr, null, 2)}\n`)
    try {
      await atomicWrite(this.options.sourcePath, source)
    } catch (error) {
      await Promise.all([
        atomicWrite(this.options.uidrPath, previousUidr),
        atomicWrite(this.options.sourcePath, previousSource),
      ])
      throw error
    }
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

export function currentSnapshot(session: ProjectSession) {
  return session.versions.find((snapshot) => snapshot.version === session.currentVersion) ?? null
}

async function atomicWrite(filePath: string, contents: string) {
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

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}
