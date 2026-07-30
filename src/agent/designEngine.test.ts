import { describe, expect, it } from 'vitest'
import { DesignEngine } from './designEngine'
import { applyPageSpecOperations } from './pageSpec'
import { createFixturePageSpec } from './pageSpecFixtures'
import { ValidationService, validatePageSpec } from './validationService'

describe('deterministic PageSpec compiler', () => {
  it('compiles a complete desktop PageSpec into UIDR and React source', () => {
    const spec = createFixturePageSpec('Create an architecture studio website')
    const compiled = new DesignEngine().compile(spec, 'v_test', 'tx_test')
    const report = new ValidationService().validate(spec, compiled)

    expect(report).toMatchObject({
      valid: true,
      checks: {
        pageSpec: true,
        uidr: true,
        source: true,
        desktopNoOverflow: true,
      },
    })
    expect(compiled.uidr.breakpoints).toEqual([
      { id: 'desktop', label: 'Desktop', width: 1180 },
    ])
    expect(compiled.uidr.nodes.page_hero_heading.content?.heading).toContain('Spaces shaped')
    expect(compiled.uidr.nodes.page_hero_heading.source?.pageSpecPath).toBe('hero.heading')
    expect(compiled.source).toContain('<PageRenderer spec={pageSpec} />')
    expect(compiled.source).not.toContain('dangerouslySetInnerHTML')
  })

  it('applies narrow structured operations without mutating the previous spec', () => {
    const current = createFixturePageSpec()
    const next = applyPageSpecOperations(current, [
      { op: 'set', path: 'hero.heading', value: 'A new focused headline.' },
      { op: 'set', path: 'sections.work.heading', value: 'Selected partnerships.' },
    ])

    expect(next.hero.heading).toBe('A new focused headline.')
    expect(next.sections[0]?.heading).toBe('Selected partnerships.')
    expect(current.hero.heading).not.toBe(next.hero.heading)
  })

  it('rejects unsafe images, mobile configuration, and content that can break the fixed canvas', () => {
    const invalid = {
      ...createFixturePageSpec(),
      hero: {
        ...createFixturePageSpec().hero,
        heading: 'x'.repeat(101),
        image: { url: 'javascript:alert(1)', alt: 'Unsafe' },
      },
      description: 'responsive mobile website',
    }
    const errors = validatePageSpec(invalid)
    const compiled = new DesignEngine().compile(invalid, 'v_invalid', 'tx_invalid')
    const report = new ValidationService().validate(invalid, compiled)

    expect(errors.join(' ')).toContain('hero.heading')
    expect(errors.join(' ')).toContain('hero.image.url')
    expect(report.valid).toBe(false)
    expect(report.checks.desktopNoOverflow).toBe(false)
  })
})

