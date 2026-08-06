import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AgentTools } from './agentTools'
import { BLANK_SOURCE, BLANK_UIDR } from './blankProject'
import { createFixturePageSpec } from './pageSpecFixtures'
import { currentSnapshot, ProjectRepository } from './projectRepository'

const directories: string[] = []

afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await import('node:fs/promises').then(({ rm }) => rm(directory, { recursive: true, force: true }))
  }
})

describe('Agent tools and project versions', () => {
  it('creates, updates, restores, and persists a project atomically', async () => {
    const fixture = await createRepositoryFixture()
    const session = await fixture.repository.createSession()
    const tools = new AgentTools(fixture.repository)

    const created = await tools.createPage(session.id, 'Create a studio site', createFixturePageSpec())
    const first = currentSnapshot(created.session)
    expect(first?.spec.title).toContain('Common Ground')

    const updated = await tools.updatePage(
      session.id,
      'Change the headline',
      [{ op: 'set', path: 'hero.heading', value: 'A sharper point of view.' }],
      ['page_hero_heading'],
    )
    expect(currentSnapshot(updated.session)?.spec.hero.heading).toBe('A sharper point of view.')
    expect(updated.session.versions).toHaveLength(2)
    expect(await readFile(fixture.sourcePath, 'utf8')).toContain('A sharper point of view.')

    const restored = await tools.restoreVersion(session.id)
    expect(currentSnapshot(restored.session)?.version).toBe(first?.version)
    expect(await readFile(fixture.sourcePath, 'utf8')).not.toContain('A sharper point of view.')

    const reloaded = await fixture.repository.getSession(session.id, true)
    expect(reloaded.currentVersion).toBe(first?.version)
  })

  it('leaves the committed version and files untouched when validation fails', async () => {
    const fixture = await createRepositoryFixture()
    const session = await fixture.repository.createSession()
    const tools = new AgentTools(fixture.repository)
    const created = await tools.createPage(session.id, 'Create a site', createFixturePageSpec())
    const beforeVersion = created.session.currentVersion
    const beforeSource = await readFile(fixture.sourcePath, 'utf8')

    await expect(
      tools.updatePage(
        session.id,
        'Break the heading',
        [{ op: 'set', path: 'hero.heading', value: 'x'.repeat(101) }],
        ['page_hero_heading'],
      ),
    ).rejects.toThrow()

    const after = await fixture.repository.getSession(session.id)
    expect(after.currentVersion).toBe(beforeVersion)
    expect(after.versions).toHaveLength(1)
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toBe(beforeSource)
  })

  it('publishes the blank project when an empty session is restored', async () => {
    const fixture = await createRepositoryFixture(true)
    const session = await fixture.repository.createSession()

    await Promise.all([
      writeFile(fixture.uidrPath, '{"version":"0.1","revision":"other","pages":[],"nodes":{},"tokens":{}}\n'),
      writeFile(fixture.sourcePath, 'export function GeneratedPage() { return <p>Other</p> }\n'),
    ])

    const restored = await fixture.repository.getSession(session.id, true)

    expect(restored.currentVersion).toBeNull()
    await expect(readFile(fixture.uidrPath, 'utf8')).resolves.toContain('"revision": "blank"')
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toBe(BLANK_SOURCE)
  })

  it('clears the current page without deleting its restorable version', async () => {
    const fixture = await createRepositoryFixture(true)
    const session = await fixture.repository.createSession()
    const tools = new AgentTools(fixture.repository)
    const created = await tools.createPage(session.id, 'Create a site', createFixturePageSpec())
    const createdVersion = created.session.currentVersion

    const cleared = await tools.clearPage(session.id)
    expect(cleared.session.currentVersion).toBeNull()
    expect(cleared.session.clearedFromVersion).toBe(createdVersion)
    expect(cleared.session.versions).toHaveLength(1)
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toBe(BLANK_SOURCE)

    const restored = await tools.restoreVersion(session.id)
    expect(restored.session.currentVersion).toBe(createdVersion)
    expect(restored.session.clearedFromVersion).toBeUndefined()
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toContain('COMMON GROUND')
  })
})

async function createRepositoryFixture(withBlankProject = false) {
  const directory = await mkdtemp(join(tmpdir(), 'copperplate-agent-tools-'))
  directories.push(directory)
  const uidrPath = join(directory, 'uidr.json')
  const sourcePath = join(directory, 'GeneratedPage.tsx')
  const dataDirectory = join(directory, 'sessions')
  await Promise.all([
    writeFile(uidrPath, '{"version":"0.1","revision":"seed","pages":[],"nodes":{},"tokens":{}}\n'),
    writeFile(sourcePath, 'export function GeneratedPage() { return null }\n'),
  ])
  const repository = new ProjectRepository({
    dataDirectory,
    uidrPath,
    sourcePath,
    ...(withBlankProject ? { blankUidr: BLANK_UIDR, blankSource: BLANK_SOURCE } : {}),
  })
  await repository.initialize()
  return { repository, uidrPath, sourcePath }
}
