import ts from 'typescript'
import { isUIDRDocument, type UIDRDocument } from '../domain'
import type { CompiledPage } from './designEngine'
import type { PageAction, PageImage, PageSection, PageSpec } from './pageSpec'

export interface ValidationReport {
  valid: boolean
  checks: {
    pageSpec: boolean
    uidr: boolean
    source: boolean
    desktopNoOverflow: boolean
  }
  errors: string[]
}

export class PageValidationError extends Error {
  constructor(readonly report: ValidationReport) {
    super(report.errors.join(' '))
    this.name = 'PageValidationError'
  }
}

export class ValidationService {
  validate(spec: unknown, compiled: CompiledPage): ValidationReport {
    const errors: string[] = []
    const pageSpecErrors = validatePageSpec(spec)
    errors.push(...pageSpecErrors)

    const uidrErrors = validateUidr(compiled.uidr)
    errors.push(...uidrErrors)

    const sourceErrors = validateSource(compiled.source)
    errors.push(...sourceErrors)

    const desktopErrors = validateDesktopConstraints(spec)
    errors.push(...desktopErrors)

    return {
      valid: errors.length === 0,
      checks: {
        pageSpec: pageSpecErrors.length === 0,
        uidr: uidrErrors.length === 0,
        source: sourceErrors.length === 0,
        desktopNoOverflow: desktopErrors.length === 0,
      },
      errors,
    }
  }

  assertValid(spec: unknown, compiled: CompiledPage): asserts spec is PageSpec {
    const report = this.validate(spec, compiled)
    if (!report.valid) throw new PageValidationError(report)
  }
}

export function validatePageSpec(value: unknown): string[] {
  const errors: string[] = []
  if (!isRecord(value)) return ['PageSpec must be a JSON object.']
  if (value.schemaVersion !== '1') errors.push('PageSpec schemaVersion must be "1".')
  validateText(value.title, 'title', 1, 100, errors)
  validateText(value.description, 'description', 1, 300, errors)
  validateTheme(value.theme, errors)
  validateHeader(value.header, errors)
  validateHero(value.hero, errors)

  if (!Array.isArray(value.sections) || value.sections.length < 2 || value.sections.length > 6) {
    errors.push('PageSpec sections must contain between 2 and 6 sections.')
  } else {
    const ids = new Set<string>()
    value.sections.forEach((section, index) => {
      validateSection(section, index, errors)
      if (isRecord(section) && typeof section.id === 'string') {
        if (ids.has(section.id)) errors.push(`Section id "${section.id}" is duplicated.`)
        ids.add(section.id)
      }
    })
  }

  validateFooter(value.footer, errors)
  return errors
}

function validateTheme(value: unknown, errors: string[]) {
  if (!isRecord(value)) {
    errors.push('PageSpec theme must be an object.')
    return
  }
  for (const key of ['background', 'surface', 'text', 'muted', 'accent', 'accentText']) {
    if (typeof value[key] !== 'string' || !/^#[0-9a-f]{6}$/iu.test(value[key])) {
      errors.push(`Theme ${key} must be a six-digit hex color.`)
    }
  }
  if (!['sans', 'serif', 'editorial'].includes(String(value.font))) {
    errors.push('Theme font must be sans, serif, or editorial.')
  }
}

function validateHeader(value: unknown, errors: string[]) {
  if (!isRecord(value)) {
    errors.push('PageSpec header must be an object.')
    return
  }
  validateText(value.brand, 'header.brand', 1, 40, errors)
  validateActions(value.nav, 'header.nav', 2, 6, errors)
  if (value.action !== undefined) validateAction(value.action, 'header.action', errors)
}

function validateHero(value: unknown, errors: string[]) {
  if (!isRecord(value)) {
    errors.push('PageSpec hero must be an object.')
    return
  }
  if (value.eyebrow !== undefined) validateText(value.eyebrow, 'hero.eyebrow', 1, 80, errors)
  validateText(value.heading, 'hero.heading', 1, 100, errors)
  validateText(value.body, 'hero.body', 1, 420, errors)
  validateAction(value.primaryAction, 'hero.primaryAction', errors)
  if (value.secondaryAction !== undefined) {
    validateAction(value.secondaryAction, 'hero.secondaryAction', errors)
  }
  validateImage(value.image, 'hero.image', errors)
}

function validateSection(value: unknown, index: number, errors: string[]) {
  if (!isRecord(value)) {
    errors.push(`Section ${index} must be an object.`)
    return
  }
  const prefix = `sections[${index}]`
  if (typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{1,30}$/u.test(value.id)) {
    errors.push(`${prefix}.id must use lowercase letters, digits, and hyphens.`)
  }
  switch (value.type) {
    case 'features':
      validateOptionalEyebrow(value, prefix, errors)
      validateText(value.heading, `${prefix}.heading`, 1, 100, errors)
      if (value.body !== undefined) validateText(value.body, `${prefix}.body`, 1, 360, errors)
      if (!Array.isArray(value.items) || value.items.length < 2 || value.items.length > 3) {
        errors.push(`${prefix}.items must contain 2 or 3 feature items.`)
      } else {
        value.items.forEach((item, itemIndex) => {
          if (!isRecord(item)) {
            errors.push(`${prefix}.items[${itemIndex}] must be an object.`)
            return
          }
          validateText(item.title, `${prefix}.items[${itemIndex}].title`, 1, 70, errors)
          validateText(item.body, `${prefix}.items[${itemIndex}].body`, 1, 260, errors)
          if (item.image !== undefined) validateImage(item.image, `${prefix}.items[${itemIndex}].image`, errors)
        })
      }
      break
    case 'split':
      validateOptionalEyebrow(value, prefix, errors)
      validateText(value.heading, `${prefix}.heading`, 1, 100, errors)
      validateText(value.body, `${prefix}.body`, 1, 480, errors)
      validateImage(value.image, `${prefix}.image`, errors)
      if (value.action !== undefined) validateAction(value.action, `${prefix}.action`, errors)
      if (value.imagePosition !== 'left' && value.imagePosition !== 'right') {
        errors.push(`${prefix}.imagePosition must be left or right.`)
      }
      break
    case 'stats':
      if (value.heading !== undefined) validateText(value.heading, `${prefix}.heading`, 1, 100, errors)
      if (!Array.isArray(value.items) || value.items.length < 2 || value.items.length > 4) {
        errors.push(`${prefix}.items must contain between 2 and 4 stats.`)
      } else {
        value.items.forEach((item, itemIndex) => {
          if (!isRecord(item)) {
            errors.push(`${prefix}.items[${itemIndex}] must be an object.`)
            return
          }
          validateText(item.value, `${prefix}.items[${itemIndex}].value`, 1, 18, errors)
          validateText(item.label, `${prefix}.items[${itemIndex}].label`, 1, 70, errors)
        })
      }
      break
    case 'testimonials':
      validateOptionalEyebrow(value, prefix, errors)
      validateText(value.heading, `${prefix}.heading`, 1, 100, errors)
      if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 2) {
        errors.push(`${prefix}.items must contain 1 or 2 testimonials.`)
      } else {
        value.items.forEach((item, itemIndex) => {
          if (!isRecord(item)) {
            errors.push(`${prefix}.items[${itemIndex}] must be an object.`)
            return
          }
          validateText(item.quote, `${prefix}.items[${itemIndex}].quote`, 1, 360, errors)
          validateText(item.name, `${prefix}.items[${itemIndex}].name`, 1, 60, errors)
          if (item.role !== undefined) validateText(item.role, `${prefix}.items[${itemIndex}].role`, 1, 90, errors)
        })
      }
      break
    case 'cta':
      validateText(value.heading, `${prefix}.heading`, 1, 100, errors)
      validateText(value.body, `${prefix}.body`, 1, 320, errors)
      validateAction(value.action, `${prefix}.action`, errors)
      break
    default:
      errors.push(`${prefix}.type is not supported.`)
  }
}

function validateFooter(value: unknown, errors: string[]) {
  if (!isRecord(value)) {
    errors.push('PageSpec footer must be an object.')
    return
  }
  validateText(value.brand, 'footer.brand', 1, 40, errors)
  validateText(value.tagline, 'footer.tagline', 1, 220, errors)
  validateActions(value.links, 'footer.links', 1, 6, errors)
  validateText(value.copyright, 'footer.copyright', 1, 120, errors)
}

function validateActions(value: unknown, path: string, min: number, max: number, errors: string[]) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    errors.push(`${path} must contain between ${min} and ${max} links.`)
    return
  }
  value.forEach((action, index) => validateAction(action, `${path}[${index}]`, errors))
}

function validateAction(value: unknown, path: string, errors: string[]) {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`)
    return
  }
  validateText(value.label, `${path}.label`, 1, 48, errors)
  if (typeof value.href !== 'string' || !isSafeHref(value.href)) {
    errors.push(`${path}.href must be an HTTPS, mail, telephone, root, or anchor URL.`)
  }
}

function validateImage(value: unknown, path: string, errors: string[]) {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`)
    return
  }
  if (typeof value.url !== 'string' || !(value.url.startsWith('https://') || value.url.startsWith('/'))) {
    errors.push(`${path}.url must use HTTPS or a root-relative asset path.`)
  }
  validateText(value.alt, `${path}.alt`, 1, 180, errors)
}

function validateOptionalEyebrow(value: Record<string, unknown>, path: string, errors: string[]) {
  if (value.eyebrow !== undefined) validateText(value.eyebrow, `${path}.eyebrow`, 1, 80, errors)
}

function validateText(value: unknown, path: string, min: number, max: number, errors: string[]) {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) {
    errors.push(`${path} must be text between ${min} and ${max} characters.`)
  }
}

function validateUidr(uidr: UIDRDocument): string[] {
  const errors: string[] = []
  if (!isUIDRDocument(uidr)) return ['Compiled UIDR does not match schema v0.1.']
  if (uidr.pages.length !== 1 || uidr.pages[0]?.root !== 'page_root') {
    errors.push('Compiled UIDR must contain exactly one desktop page.')
  }
  const breakpoints = Array.isArray(uidr.breakpoints) ? uidr.breakpoints : []
  if (breakpoints.length !== 1 || breakpoints[0]?.id !== 'desktop' || breakpoints[0]?.width !== 1180) {
    errors.push('Compiled UIDR must contain only the 1180px desktop breakpoint.')
  }
  for (const node of Object.values(uidr.nodes)) {
    for (const child of node.children) {
      if (!uidr.nodes[child]) errors.push(`UIDR node "${node.id}" references missing child "${child}".`)
    }
    if (node.overrides && 'mobile' in node.overrides) {
      errors.push(`UIDR node "${node.id}" contains a mobile override.`)
    }
  }
  return errors
}

function validateSource(source: string): string[] {
  const errors: string[] = []
  const result = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      isolatedModules: true,
    },
    reportDiagnostics: true,
    fileName: 'GeneratedPage.tsx',
  })
  for (const diagnostic of result.diagnostics ?? []) {
    errors.push(`Generated React source: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`)
  }
  if (!source.includes('<PageRenderer spec={pageSpec} />')) {
    errors.push('Generated React source must render the deterministic PageRenderer.')
  }
  if (/dangerouslySetInnerHTML|eval\s*\(|new Function/u.test(source)) {
    errors.push('Generated React source contains a forbidden execution primitive.')
  }
  return errors
}

function validateDesktopConstraints(value: unknown): string[] {
  if (!isRecord(value)) return ['Desktop validation requires a valid PageSpec object.']
  const serialized = JSON.stringify(value)
  const errors: string[] = []
  if (serialized.length > 45_000) errors.push('PageSpec is too large for the fixed desktop renderer.')
  if (serialized.includes('mobile') || serialized.includes('responsive')) {
    errors.push('PageSpec must not contain mobile or responsive configuration.')
  }
  return errors
}

function isSafeHref(value: string) {
  return /^(?:https:\/\/|mailto:|tel:|\/|#)/u.test(value) && !/[\u0000-\u001f]/u.test(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export type ValidatedPageSpec = PageSpec
export type ValidatedPageSection = PageSection
export type ValidatedPageAction = PageAction
export type ValidatedPageImage = PageImage

