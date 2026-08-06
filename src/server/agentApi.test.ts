import { mkdtemp, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AgentService } from '../agent/agentService'
import { FixtureModelAdapter } from '../agent/modelAdapter'
import { currentSnapshot, ProjectRepository } from '../agent/projectRepository'
import { AgentApiRouter } from './agentApi'

const directories: string[] = []
const servers: Server[] = []

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))))
  for (const directory of directories.splice(0)) {
    await import('node:fs/promises').then(({ rm }) => rm(directory, { recursive: true, force: true }))
  }
})

describe('Agent session HTTP API', () => {
  it('creates a session, streams generation events, and restores project state', async () => {
    const fixture = await startFixtureServer()
    const { baseUrl } = fixture
    const createdResponse = await fetch(`${baseUrl}/api/sessions`, { method: 'POST' })
    expect(createdResponse.status).toBe(201)
    const created = (await createdResponse.json()) as { session: { id: string; project: null } }
    expect(created.session.project).toBeNull()

    const emptyExportResponse = await fetch(
      `${baseUrl}/api/sessions/${created.session.id}/export`,
    )
    expect(emptyExportResponse.status).toBe(409)

    const streamResponse = await fetch(`${baseUrl}/api/sessions/${created.session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Create an architecture studio website' }),
    })
    expect(streamResponse.headers.get('content-type')).toContain('text/event-stream')
    const stream = await streamResponse.text()
    expect(stream).toContain('event: status')
    expect(stream).toContain('event: text.delta')
    expect(stream).toContain('event: project.updated')
    expect(stream).toContain('event: message.completed')
    expect(stream).not.toContain('uidr')
    expect(stream).not.toContain('operations')

    const exportResponse = await fetch(`${baseUrl}/api/sessions/${created.session.id}/export`)
    expect(exportResponse.status).toBe(200)
    expect(exportResponse.headers.get('content-type')).toBe('application/zip')
    expect(exportResponse.headers.get('content-disposition')).toContain(
      'form-field-architecture-source.zip',
    )
    expect(await exportResponse.text()).toContain('FORM / FIELD')

    const updateResponse = await fetch(`${baseUrl}/api/sessions/${created.session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Change the headline to "A restored headline."' }),
    })
    expect(await updateResponse.text()).toContain('event: project.updated')
    expect(await import('node:fs/promises').then(({ readFile }) => readFile(fixture.sourcePath, 'utf8'))).toContain(
      'A restored headline.',
    )

    const restoreResponse = await fetch(`${baseUrl}/api/sessions/${created.session.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Undo the last change' }),
    })
    expect(await restoreResponse.text()).toContain('event: project.updated')
    expect(await import('node:fs/promises').then(({ readFile }) => readFile(fixture.sourcePath, 'utf8'))).not.toContain(
      'A restored headline.',
    )

    const restoredResponse = await fetch(`${baseUrl}/api/sessions/${created.session.id}`)
    const restored = (await restoredResponse.json()) as {
      session: { project: { title: string }; messages: unknown[] }
    }
    expect(restored.session.project.title).toBe('Form / Field Architecture')
    expect(restored.session.messages).toHaveLength(7)
  })
})

async function startFixtureServer() {
  const directory = await mkdtemp(join(tmpdir(), 'copperplate-agent-api-'))
  directories.push(directory)
  const uidrPath = join(directory, 'uidr.json')
  const sourcePath = join(directory, 'GeneratedPage.tsx')
  await Promise.all([
    writeFile(uidrPath, '{"version":"0.1","revision":"seed","pages":[],"nodes":{},"tokens":{}}\n'),
    writeFile(sourcePath, 'export function GeneratedPage() { return null }\n'),
  ])
  const repository = new ProjectRepository({
    dataDirectory: join(directory, 'sessions'),
    uidrPath,
    sourcePath,
  })
  const router = new AgentApiRouter(
    new AgentService(repository, new FixtureModelAdapter()),
    async (sessionId) => {
      const project = currentSnapshot(await repository.getSession(sessionId))
      return project
        ? {
            archive: Buffer.from(project.source),
            filename: 'form-field-architecture-source.zip',
          }
        : null
    },
  )
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    void router.handle(request, response, pathname, '/api').then((handled) => {
      if (!handled) {
        response.statusCode = 404
        response.end()
      }
    })
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind.')
  return { baseUrl: `http://127.0.0.1:${address.port}`, sourcePath }
}
