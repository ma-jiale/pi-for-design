import type { IncomingMessage, ServerResponse } from 'node:http'
import { AgentService, type SendAgentMessageInput } from '../agent/agentService'
import { SessionNotFoundError } from '../agent/projectRepository'

const MAX_MESSAGE_BYTES = 128_000

export interface SessionExportArchive {
  archive: Buffer
  filename: string
}

export type SessionExporter = (sessionId: string) => Promise<SessionExportArchive | null>

export class AgentApiRouter {
  constructor(
    private readonly service: AgentService,
    private readonly exportSession?: SessionExporter,
  ) {}

  async handle(
    request: IncomingMessage,
    response: ServerResponse,
    pathname: string,
    apiPrefix: string,
  ): Promise<boolean> {
    const sessionsPath = `${apiPrefix}/sessions`
    if (pathname === sessionsPath) {
      try {
        assertMethod(request, 'POST')
        await consumeBody(request)
        sendJson(response, 201, { ok: true, session: await this.service.createSession() })
      } catch (error) {
        sendError(response, error)
      }
      return true
    }

    const match = pathname.match(
      new RegExp(
        `^${escapeRegExp(sessionsPath)}/(session_[a-f0-9-]+)(/(?:messages|export))?$`,
        'u',
      ),
    )
    if (!match) return false

    const sessionId = match[1]
    const messagesRoute = match[2] === '/messages'
    const exportRoute = match[2] === '/export'
    try {
      if (exportRoute) {
        assertMethod(request, 'GET')
        if (!this.exportSession) {
          throw new AgentApiError(501, 'Session export is unavailable.')
        }
        const result = await this.exportSession(sessionId)
        if (!result) throw new AgentApiError(409, 'Create a website before exporting source.')
        sendArchive(response, result.archive, result.filename)
        return true
      }

      if (!messagesRoute) {
        assertMethod(request, 'GET')
        sendJson(response, 200, { ok: true, session: await this.service.getSession(sessionId) })
        return true
      }

      assertMethod(request, 'POST')
      const input = normalizeMessageInput(await readJsonBody(request))
      response.statusCode = 200
      response.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      response.setHeader('Cache-Control', 'no-store, no-transform')
      response.setHeader('Connection', 'keep-alive')
      response.flushHeaders()
      for await (const event of this.service.sendMessage(sessionId, input)) {
        response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
      }
      response.end()
    } catch (error) {
      if (response.headersSent) {
        response.write(
          `event: error\ndata: ${JSON.stringify({
            type: 'error',
            message: {
              id: 'stream-error',
              role: 'error',
              text: naturalApiError(error),
              createdAt: new Date().toISOString(),
            },
          })}\n\n`,
        )
        response.end()
      } else {
        sendError(response, error)
      }
    }
    return true
  }
}

function normalizeMessageInput(value: unknown): SendAgentMessageInput {
  if (!isRecord(value) || typeof value.message !== 'string' || !value.message.trim()) {
    throw new AgentApiError(400, 'Message must contain non-empty text.')
  }
  if (
    value.selection !== undefined &&
    (!Array.isArray(value.selection) || !value.selection.every((entry) => typeof entry === 'string'))
  ) {
    throw new AgentApiError(400, 'Selection must be a list of element ids.')
  }
  return {
    message: value.message,
    selection: Array.isArray(value.selection) ? value.selection : [],
  }
}

class AgentApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
    this.name = 'AgentApiError'
  }
}

function assertMethod(request: IncomingMessage, expected: string) {
  if (request.method !== expected) throw new AgentApiError(405, `Use ${expected} for this endpoint.`)
}

async function readJsonBody(request: IncomingMessage) {
  const source = await readBody(request)
  try {
    return JSON.parse(source)
  } catch {
    throw new AgentApiError(400, 'Request body is not valid JSON.')
  }
}

async function consumeBody(request: IncomingMessage) {
  await readBody(request, true)
}

async function readBody(request: IncomingMessage, optional = false) {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bytes += buffer.length
    if (bytes > MAX_MESSAGE_BYTES) throw new AgentApiError(413, 'Request is too large.')
    chunks.push(buffer)
  }
  const source = Buffer.concat(chunks).toString('utf8')
  if (!optional && !source.trim()) throw new AgentApiError(400, 'Request body cannot be empty.')
  return source
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(`${JSON.stringify(body)}\n`)
}

function sendArchive(response: ServerResponse, archive: Buffer, filename: string) {
  const safeFilename = filename.replace(/[^a-z0-9._-]+/giu, '-')
  response.statusCode = 200
  response.setHeader('Content-Type', 'application/zip')
  response.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`)
  response.setHeader('Content-Length', String(archive.length))
  response.setHeader('Cache-Control', 'no-store')
  response.end(archive)
}

function sendError(response: ServerResponse, error: unknown) {
  const status = error instanceof AgentApiError
    ? error.status
    : error instanceof SessionNotFoundError
      ? 404
      : 500
  sendJson(response, status, { ok: false, error: naturalApiError(error) })
}

function naturalApiError(error: unknown) {
  if (error instanceof SessionNotFoundError) return error.message
  if (error instanceof AgentApiError) return error.message
  return 'The design session is unavailable right now.'
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}
