export interface PageAction {
  label: string
  href: string
}

export interface PageImage {
  url: string
  alt: string
}

export interface PageTheme {
  background: string
  surface: string
  text: string
  muted: string
  accent: string
  accentText: string
  font: 'sans' | 'serif' | 'editorial'
}

export interface PageHeader {
  brand: string
  nav: PageAction[]
  action?: PageAction
}

export interface PageHero {
  eyebrow?: string
  heading: string
  body: string
  primaryAction: PageAction
  secondaryAction?: PageAction
  image: PageImage
}

export interface FeatureItem {
  title: string
  body: string
  image?: PageImage
}

export interface FeaturesSection {
  id: string
  type: 'features'
  eyebrow?: string
  heading: string
  body?: string
  items: FeatureItem[]
}

export interface SplitSection {
  id: string
  type: 'split'
  eyebrow?: string
  heading: string
  body: string
  image: PageImage
  action?: PageAction
  imagePosition: 'left' | 'right'
}

export interface StatItem {
  value: string
  label: string
}

export interface StatsSection {
  id: string
  type: 'stats'
  heading?: string
  items: StatItem[]
}

export interface TestimonialItem {
  quote: string
  name: string
  role?: string
}

export interface TestimonialsSection {
  id: string
  type: 'testimonials'
  eyebrow?: string
  heading: string
  items: TestimonialItem[]
}

export interface CtaSection {
  id: string
  type: 'cta'
  heading: string
  body: string
  action: PageAction
}

export type PageSection =
  | FeaturesSection
  | SplitSection
  | StatsSection
  | TestimonialsSection
  | CtaSection

export interface PageFooter {
  brand: string
  tagline: string
  links: PageAction[]
  copyright: string
}

export interface PageSpec {
  schemaVersion: '1'
  title: string
  description: string
  theme: PageTheme
  header: PageHeader
  hero: PageHero
  sections: PageSection[]
  footer: PageFooter
}

export type PageSpecOperation =
  | { op: 'set'; path: string; value: unknown }
  | { op: 'add_section'; section: PageSection; index?: number }
  | { op: 'replace_section'; sectionId: string; section: PageSection }
  | { op: 'remove_section'; sectionId: string }

const SAFE_KEY = /^[A-Za-z][A-Za-z0-9]*$/u

export class PageSpecOperationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PageSpecOperationError'
  }
}

export function applyPageSpecOperations(
  current: PageSpec,
  operations: readonly PageSpecOperation[],
): PageSpec {
  const next = structuredClone(current)

  for (const operation of operations) {
    switch (operation.op) {
      case 'set':
        setPageSpecValue(next, operation.path, operation.value)
        break
      case 'add_section': {
        if (next.sections.some((section) => section.id === operation.section.id)) {
          throw new PageSpecOperationError(`Section "${operation.section.id}" already exists.`)
        }
        const index = Math.min(
          next.sections.length,
          Math.max(0, operation.index ?? next.sections.length),
        )
        next.sections.splice(index, 0, structuredClone(operation.section))
        break
      }
      case 'replace_section': {
        const index = next.sections.findIndex((section) => section.id === operation.sectionId)
        if (index < 0) {
          throw new PageSpecOperationError(`Section "${operation.sectionId}" was not found.`)
        }
        if (
          operation.section.id !== operation.sectionId &&
          next.sections.some((section) => section.id === operation.section.id)
        ) {
          throw new PageSpecOperationError(`Section "${operation.section.id}" already exists.`)
        }
        next.sections[index] = structuredClone(operation.section)
        break
      }
      case 'remove_section': {
        const index = next.sections.findIndex((section) => section.id === operation.sectionId)
        if (index < 0) {
          throw new PageSpecOperationError(`Section "${operation.sectionId}" was not found.`)
        }
        next.sections.splice(index, 1)
        break
      }
    }
  }

  return next
}

function setPageSpecValue(page: PageSpec, path: string, value: unknown) {
  const segments = path.split('.').filter(Boolean)
  if (segments.length < 2 || segments.some((segment) => !SAFE_KEY.test(segment))) {
    throw new PageSpecOperationError(`PageSpec path "${path}" is not allowed.`)
  }

  let target: unknown = page
  let startIndex = 0

  if (segments[0] === 'sections') {
    if (segments.length < 3) {
      throw new PageSpecOperationError('Section paths must include a section id and field.')
    }
    target = page.sections.find((section) => section.id === segments[1])
    if (!target) throw new PageSpecOperationError(`Section "${segments[1]}" was not found.`)
    startIndex = 2
  }

  for (let index = startIndex; index < segments.length - 1; index += 1) {
    if (!isMutableRecord(target)) {
      throw new PageSpecOperationError(`PageSpec path "${path}" does not resolve to an object.`)
    }
    target = target[segments[index]]
  }

  if (!isMutableRecord(target)) {
    throw new PageSpecOperationError(`PageSpec path "${path}" does not resolve to an object.`)
  }

  const key = segments.at(-1) as string
  if (!(key in target)) {
    const optionalKeys = new Set(['eyebrow', 'body', 'action', 'secondaryAction', 'heading'])
    if (!optionalKeys.has(key)) {
      throw new PageSpecOperationError(`PageSpec field "${path}" does not exist.`)
    }
  }
  target[key] = structuredClone(value)
}

function isMutableRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

