import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { PatcherError, patchJsxSource } from './jsxPatcher'

let fixture = ''

beforeAll(async () => {
  fixture = await readFile(
    new URL('./__fixtures__/GeneratedPage.tsx.txt', import.meta.url),
    'utf8',
  )
})

describe('patchJsxSource', () => {
  it('patches text, className and props without reprinting the file', () => {
    const result = patchJsxSource(fixture, {
      scope: ['hero'],
      operations: [
        {
          id: 'op_text',
          op: 'set_text',
          target: 'hero_title',
          value: 'A focused headline',
        },
        {
          id: 'op_class',
          op: 'set_class',
          target: 'hero_cta',
          value: 'button button-primary',
        },
        {
          id: 'op_prop',
          op: 'set_prop',
          target: 'hero_cta',
          name: 'aria-label',
          value: 'Start designing',
        },
      ],
    })

    const expected = fixture
      .replace('Make something clear', 'A focused headline')
      .replace('button button-old', 'button button-primary')
      .replace(
        "className='button button-primary'>",
        "className='button button-primary' aria-label=\"Start designing\">",
      )

    expect(result.code).toBe(expected)
    expect(result.changedRanges).toHaveLength(3)
    expect(result.changedRanges.map((change) => change.allowedByScope)).toEqual([
      'hero',
      'hero',
      'hero',
    ])
    expect(result.changedRanges[0].before.changedText).toBe(
      'Make something clear',
    )
    expect(result.changedRanges[0].after.changedText).toBe(
      'A focused headline',
    )
    expect(result.changedRanges[0].before.snippet).toContain(
      'Make something clear',
    )
    expect(result.changedRanges[0].after.snippet).toContain(
      'A focused headline',
    )
  })

  it('allows the scope root itself to be patched', () => {
    const result = patchJsxSource(fixture, {
      scope: ['hero'],
      operations: [
        {
          op: 'set_class',
          target: 'hero',
          value: 'hero-shell hero-roomy',
        },
      ],
    })

    expect(result.code).toContain('className="hero-shell hero-roomy"')
  })

  it('rejects a target outside the declared scope', () => {
    const error = captureError(() =>
      patchJsxSource(fixture, {
        scope: ['hero'],
        operations: [
          {
            op: 'set_text',
            target: 'footer',
            value: 'This must not change',
          },
        ],
      }),
    )

    expect(error).toBeInstanceOf(PatcherError)
    expect(error).toMatchObject({ code: 'SCOPE_VIOLATION' })
  })

  it('rejects attempts to mutate the stable data-uidr locator', () => {
    const error = captureError(() =>
      patchJsxSource(fixture, {
        scope: ['hero'],
        operations: [
          {
            op: 'set_prop',
            target: 'hero_title',
            name: 'data-uidr',
            value: 'different_id',
          },
        ],
      }),
    )

    expect(error).toBeInstanceOf(PatcherError)
    expect(error).toMatchObject({ code: 'INVALID_PROP' })
  })

  it('does not rewrite dynamic or structured children as text', () => {
    const source = `export const Page = () => (
  <section data-uidr="hero">
    <h1 data-uidr="title"><em>Nested</em> title</h1>
  </section>
)`

    const error = captureError(() =>
      patchJsxSource(source, {
        scope: ['hero'],
        operations: [
          { op: 'set_text', target: 'title', value: 'Unsafe rewrite' },
        ],
      }),
    )

    expect(error).toBeInstanceOf(PatcherError)
    expect(error).toMatchObject({ code: 'UNSUPPORTED_TEXT_TARGET' })
  })
})

function captureError(callback: () => unknown): unknown {
  try {
    callback()
  } catch (error) {
    return error
  }
  throw new Error('Expected callback to throw.')
}
