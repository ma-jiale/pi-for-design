import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AgentService, type AgentStreamEvent } from './agentService'
import { BLANK_SOURCE, BLANK_UIDR } from './blankProject'
import type { AgentModelInput, AgentPlan, ModelAdapter } from './modelAdapter'
import { createFixturePageSpec } from './pageSpecFixtures'
import { currentSnapshot, ProjectRepository } from './projectRepository'

const directories: string[] = []

afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await import('node:fs/promises').then(({ rm }) => rm(directory, { recursive: true, force: true }))
  }
})

describe('AgentService confirmation policy', () => {
  it('requires a natural-language confirmation before replacing an existing website', async () => {
    const repository = await createRepositoryFixture()
    const replacement = createFixturePageSpec('Create a technology platform website')
    const model = new SequenceModelAdapter([
      {
        tool: 'create_page',
        reply: 'Created the first website.',
        page: createFixturePageSpec('Create an architecture studio website'),
      },
      {
        tool: 'create_page',
        reply: 'Replaced the website.',
        page: replacement,
      },
    ])
    const service = new AgentService(repository, model)
    const session = await service.createSession()

    const firstEvents = await collect(service.sendMessage(session.id, { message: 'Create a site' }))
    expect(firstEvents.some((event) => event.type === 'project.updated')).toBe(true)
    const firstVersion = (await repository.getSession(session.id)).currentVersion

    const replacementEvents = await collect(
      service.sendMessage(session.id, { message: 'Replace this with a new site' }),
    )
    expect(replacementEvents.some((event) => event.type === 'project.updated')).toBe(false)
    expect(replacementEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'message.completed',
          message: expect.objectContaining({ text: expect.stringContaining('Reply “confirm”') }),
        }),
      ]),
    )
    expect((await repository.getSession(session.id)).currentVersion).toBe(firstVersion)

    const confirmedEvents = await collect(
      service.sendMessage(session.id, { message: 'confirm' }),
    )
    expect(confirmedEvents.some((event) => event.type === 'project.updated')).toBe(true)
    const confirmed = await repository.getSession(session.id)
    expect(confirmed.currentVersion).not.toBe(firstVersion)
    expect(currentSnapshot(confirmed)?.spec.title).toBe(replacement.title)
  })

  it('handles clear and export commands without calling the model', async () => {
    const repository = await createRepositoryFixture(true)
    const model = new SequenceModelAdapter([
      {
        tool: 'create_page',
        reply: 'Created the website.',
        page: createFixturePageSpec(),
      },
    ])
    const service = new AgentService(repository, model)
    const session = await service.createSession()

    await collect(service.sendMessage(session.id, { message: 'Create a site' }))
    expect(model.callCount).toBe(1)

    const exportEvents = await collect(
      service.sendMessage(session.id, { message: '/export' }),
    )
    expect(exportEvents.some((event) => event.type === 'export.ready')).toBe(true)

    const requested = await collect(service.sendMessage(session.id, { message: '/clear' }))
    expect(requested.some((event) => event.type === 'project.cleared')).toBe(false)
    expect(currentSnapshot(await repository.getSession(session.id))).not.toBeNull()

    const cleared = await collect(
      service.sendMessage(session.id, { message: '/clear confirm' }),
    )
    expect(cleared.some((event) => event.type === 'project.cleared')).toBe(true)
    expect(currentSnapshot(await repository.getSession(session.id))).toBeNull()

    const restored = await collect(service.sendMessage(session.id, { message: 'undo' }))
    expect(restored.some((event) => event.type === 'project.updated')).toBe(true)
    expect(currentSnapshot(await repository.getSession(session.id))).not.toBeNull()
    expect(model.callCount).toBe(1)

    const unknown = await collect(service.sendMessage(session.id, { message: '/unknown' }))
    expect(unknown).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'message.completed',
          message: expect.objectContaining({ text: expect.stringContaining('Unknown command') }),
        }),
      ]),
    )
    expect(model.callCount).toBe(1)
  })
})

class SequenceModelAdapter implements ModelAdapter {
  callCount = 0

  constructor(private readonly plans: AgentPlan[]) {}

  async plan(_input: AgentModelInput) {
    this.callCount += 1
    const plan = this.plans.shift()
    if (!plan) throw new Error('No test plan remains.')
    return plan
  }
}

async function collect(stream: AsyncGenerator<AgentStreamEvent>) {
  const events: AgentStreamEvent[] = []
  for await (const event of stream) events.push(event)
  return events
}

async function createRepositoryFixture(withBlankProject = false) {
  const directory = await mkdtemp(join(tmpdir(), 'copperplate-agent-service-'))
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
    ...(withBlankProject ? { blankUidr: BLANK_UIDR, blankSource: BLANK_SOURCE } : {}),
  })
  await repository.initialize()
  return repository
}
