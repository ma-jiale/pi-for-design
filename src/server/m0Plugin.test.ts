import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ApiError, PatchApiService } from './m0Plugin'

let uidrFixture = ''
let sourceFixture = ''
const temporaryDirectories: string[] = []

beforeAll(async () => {
  ;[uidrFixture, sourceFixture] = await Promise.all([
    readFile(new URL('./__fixtures__/uidr.json', import.meta.url), 'utf8'),
    readFile(
      new URL('./__fixtures__/GeneratedPage.tsx.txt', import.meta.url),
      'utf8',
    ),
  ])
})

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  )
})

describe('PatchApiService', () => {
  it('updates UIDR first-class state and the matching generated JSX', async () => {
    const fixture = await createServiceFixture()
    const response = await fixture.service.applyPatch({
      id: 'tx_change_hero',
      baseVersion: 'v_seed',
      scope: ['hero'],
      operations: [
        {
          op: 'set_text',
          target: 'hero_title',
          value: 'A focused headline',
        },
        {
          op: 'set_class',
          target: 'hero_cta',
          value: 'button button-primary',
        },
        {
          op: 'set_prop',
          target: 'hero_cta',
          name: 'aria-label',
          value: 'Begin designing',
        },
      ],
    })

    expect(response.ok).toBe(true)
    expect(response.version).not.toBe('v_seed')
    expect(response.uidr.revision).toBe(response.version)
    expect(response.uidr.nodes.hero_title.content?.text).toBe(
      'A focused headline',
    )
    expect(response.uidr.nodes.hero_cta.className).toBe(
      'button button-primary',
    )
    expect(response.uidr.nodes.hero_cta.props?.['aria-label']).toBe(
      'Begin designing',
    )
    expect(response.changes).toHaveLength(3)

    const persistedUidr = JSON.parse(await readFile(fixture.uidrPath, 'utf8'))
    const persistedSource = await readFile(fixture.sourcePath, 'utf8')
    expect(persistedUidr.revision).toBe(response.version)
    expect(persistedSource).toContain('A focused headline')
    expect(persistedSource).toContain('className="button button-primary"')
    expect(persistedSource).toContain('aria-label="Begin designing"')
    expect(persistedSource).toContain('Keep this exactly as it is.')
  })

  it('rejects a stale baseVersion without touching either file', async () => {
    const fixture = await createServiceFixture()

    await expect(
      fixture.service.applyPatch({
        baseVersion: 'v_old',
        scope: ['hero'],
        operations: [
          { op: 'set_text', target: 'hero_title', value: 'Stale edit' },
        ],
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'BASE_VERSION_MISMATCH',
    } satisfies Partial<ApiError>)

    await expect(readFile(fixture.uidrPath, 'utf8')).resolves.toBe(uidrFixture)
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toBe(
      sourceFixture,
    )
  })

  it('rejects a UIDR descendant violation before committing files', async () => {
    const fixture = await createServiceFixture()

    await expect(
      fixture.service.applyPatch({
        baseVersion: 'v_seed',
        scope: ['hero'],
        operations: [
          { op: 'set_text', target: 'footer', value: 'Out of bounds' },
        ],
      }),
    ).rejects.toMatchObject({ name: 'ScopeValidationError' })

    await expect(readFile(fixture.uidrPath, 'utf8')).resolves.toBe(uidrFixture)
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toBe(
      sourceFixture,
    )
  })

  it('restores the startup snapshot through reset', async () => {
    const fixture = await createServiceFixture()
    await fixture.service.applyPatch({
      id: 'tx_then_reset',
      baseVersion: 'v_seed',
      scope: ['hero'],
      operations: [
        { op: 'set_text', target: 'hero_title', value: 'Temporary edit' },
      ],
    })

    const reset = await fixture.service.reset()

    expect(reset).toMatchObject({ ok: true, reset: true, version: 'v_seed' })
    await expect(readFile(fixture.uidrPath, 'utf8')).resolves.toBe(uidrFixture)
    await expect(readFile(fixture.sourcePath, 'utf8')).resolves.toBe(
      sourceFixture,
    )
  })
})

async function createServiceFixture(): Promise<{
  service: PatchApiService
  uidrPath: string
  sourcePath: string
}> {
  const directory = await mkdtemp(join(tmpdir(), 'copperplate-m0-'))
  temporaryDirectories.push(directory)
  const uidrPath = join(directory, 'uidr.json')
  const sourcePath = join(directory, 'GeneratedPage.tsx')
  await Promise.all([
    writeFile(uidrPath, uidrFixture, 'utf8'),
    writeFile(sourcePath, sourceFixture, 'utf8'),
  ])

  const service = new PatchApiService({ uidrPath, sourcePath })
  await service.initialize()
  return { service, uidrPath, sourcePath }
}
