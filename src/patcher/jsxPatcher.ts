import { readFile, writeFile } from 'node:fs/promises'
import {
  type JsxElement,
  type JsxSelfClosingElement,
  Node,
  Project,
  SyntaxKind,
  type SourceFile,
} from 'ts-morph'

const UIDR_ATTRIBUTE = 'data-uidr'

export type LocalPatchOperation =
  | {
      id?: string
      op: 'set_text'
      target: string
      path?: string
      value: string
    }
  | {
      id?: string
      op: 'set_class'
      target: string
      value: string
    }
  | {
      id?: string
      op: 'set_prop'
      target: string
      name: string
      value: unknown
    }

export interface LocalPatchRequest {
  scope: readonly string[]
  operations: readonly LocalPatchOperation[]
  snippetRadius?: number
}

export interface TextRange {
  start: number
  end: number
}

export interface ChangeSnapshot {
  range: TextRange
  changedText: string
  snippet: string
  snippetRange: TextRange
}

/**
 * Ranges are relative to the source immediately before and after this
 * operation. This makes a sequence containing multiple size-changing edits
 * unambiguous.
 */
export interface ChangedRange {
  operationIndex: number
  operationId?: string
  op: LocalPatchOperation['op']
  target: string
  allowedByScope: string
  before: ChangeSnapshot
  after: ChangeSnapshot
}

export interface LocalPatchResult {
  code: string
  changedRanges: ChangedRange[]
}

export type PatcherErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_PROP'
  | 'TARGET_NOT_FOUND'
  | 'DUPLICATE_TARGET'
  | 'SCOPE_VIOLATION'
  | 'UNSUPPORTED_TEXT_TARGET'

export class PatcherError extends Error {
  readonly code: PatcherErrorCode
  readonly details?: Record<string, unknown>

  constructor(
    code: PatcherErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'PatcherError'
    this.code = code
    this.details = details
  }
}

type UidrJsxNode = JsxElement | JsxSelfClosingElement

interface PendingEdit {
  start: number
  end: number
  replacement: string
}

interface LocatedTarget {
  node: UidrJsxNode
  allowedByScope: string
}

export function patchJsxSource(
  source: string,
  request: LocalPatchRequest,
): LocalPatchResult {
  validateRequest(request)

  let code = source
  const changedRanges: ChangedRange[] = []
  const snippetRadius = request.snippetRadius ?? 80

  request.operations.forEach((operation, operationIndex) => {
    const sourceFile = parseTsx(code)
    const target = locateAndAuthorizeTarget(
      sourceFile,
      operation.target,
      new Set(request.scope),
    )
    const edit = operationToEdit(code, target.node, operation)

    if (code.slice(edit.start, edit.end) === edit.replacement) {
      return
    }

    const beforeCode = code
    const beforeRange = { start: edit.start, end: edit.end }
    const before = snapshot(beforeCode, beforeRange, snippetRadius)

    code =
      beforeCode.slice(0, edit.start) +
      edit.replacement +
      beforeCode.slice(edit.end)

    const afterRange = {
      start: edit.start,
      end: edit.start + edit.replacement.length,
    }

    changedRanges.push({
      operationIndex,
      operationId: operation.id,
      op: operation.op,
      target: operation.target,
      allowedByScope: target.allowedByScope,
      before,
      after: snapshot(code, afterRange, snippetRadius),
    })
  })

  return { code, changedRanges }
}

export async function patchJsxFile(
  filePath: string,
  request: LocalPatchRequest,
): Promise<LocalPatchResult> {
  const source = await readFile(filePath, 'utf8')
  const result = patchJsxSource(source, request)

  if (result.code !== source) {
    await writeFile(filePath, result.code, 'utf8')
  }

  return result
}

function validateRequest(request: LocalPatchRequest): void {
  if (!request || !Array.isArray(request.scope) || request.scope.length === 0) {
    throw new PatcherError(
      'INVALID_REQUEST',
      'A patch must declare at least one scope root.',
    )
  }

  if (!Array.isArray(request.operations)) {
    throw new PatcherError(
      'INVALID_REQUEST',
      'Patch operations must be an array.',
    )
  }

  for (const scopeId of request.scope) {
    if (typeof scopeId !== 'string' || scopeId.length === 0) {
      throw new PatcherError(
        'INVALID_REQUEST',
        'Every scope entry must be a non-empty UIDR node id.',
      )
    }
  }
}

function parseTsx(source: string): SourceFile {
  const project = new Project({
    useInMemoryFileSystem: true,
  })

  return project.createSourceFile('GeneratedPage.tsx', source, {
    overwrite: true,
  })
}

function locateAndAuthorizeTarget(
  sourceFile: SourceFile,
  targetId: string,
  scope: ReadonlySet<string>,
): LocatedTarget {
  const matches = findUIdrNodes(sourceFile).filter(
    (node) => readUIdrId(node) === targetId,
  )

  if (matches.length === 0) {
    throw new PatcherError(
      'TARGET_NOT_FOUND',
      `No JSX node has ${UIDR_ATTRIBUTE}="${targetId}".`,
      { target: targetId },
    )
  }

  if (matches.length > 1) {
    throw new PatcherError(
      'DUPLICATE_TARGET',
      `Expected one JSX node for "${targetId}", found ${matches.length}.`,
      { target: targetId, count: matches.length },
    )
  }

  const node = matches[0]
  let ancestor: Node | undefined = node

  while (ancestor) {
    if (isUIdrJsxNode(ancestor)) {
      const ancestorId = readUIdrId(ancestor)
      if (ancestorId && scope.has(ancestorId)) {
        return { node, allowedByScope: ancestorId }
      }
    }
    ancestor = ancestor.getParent()
  }

  throw new PatcherError(
    'SCOPE_VIOLATION',
    `Target "${targetId}" is not one of the declared scope roots or a JSX descendant of one.`,
    { target: targetId, scope: [...scope] },
  )
}

function findUIdrNodes(sourceFile: SourceFile): UidrJsxNode[] {
  return [
    ...sourceFile.getDescendantsOfKind(SyntaxKind.JsxElement),
    ...sourceFile.getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement),
  ]
}

function isUIdrJsxNode(node: Node): node is UidrJsxNode {
  return Node.isJsxElement(node) || Node.isJsxSelfClosingElement(node)
}

function getOpeningNode(node: UidrJsxNode) {
  return Node.isJsxElement(node) ? node.getOpeningElement() : node
}

function readUIdrId(node: UidrJsxNode): string | undefined {
  const attribute = getOpeningNode(node)
    .getAttributes()
    .find(
      (candidate) =>
        Node.isJsxAttribute(candidate) &&
        candidate.getNameNode().getText() === UIDR_ATTRIBUTE,
    )

  if (!attribute || !Node.isJsxAttribute(attribute)) {
    return undefined
  }

  const initializer = attribute.getInitializer()
  if (!initializer) {
    return undefined
  }

  if (Node.isStringLiteral(initializer)) {
    return initializer.getLiteralValue()
  }

  if (Node.isJsxExpression(initializer)) {
    const expression = initializer.getExpression()
    if (expression && Node.isStringLiteral(expression)) {
      return expression.getLiteralValue()
    }
  }

  return undefined
}

function operationToEdit(
  source: string,
  target: UidrJsxNode,
  operation: LocalPatchOperation,
): PendingEdit {
  switch (operation.op) {
    case 'set_text':
      return textEdit(source, target, operation.value)
    case 'set_class':
      return attributeEdit(source, target, 'className', operation.value)
    case 'set_prop':
      return attributeEdit(source, target, operation.name, operation.value)
  }
}

function textEdit(
  source: string,
  target: UidrJsxNode,
  value: string,
): PendingEdit {
  if (!Node.isJsxElement(target)) {
    throw new PatcherError(
      'UNSUPPORTED_TEXT_TARGET',
      `Cannot set text on the self-closing JSX node "${readUIdrId(target)}".`,
    )
  }

  const children = target.getJsxChildren()
  const openingEnd = target.getOpeningElement().getEnd()
  const closingStart = target.getClosingElement().getStart()

  if (children.length === 0) {
    return {
      start: openingEnd,
      end: closingStart,
      replacement: formatJsxText(value),
    }
  }

  if (children.length === 1 && Node.isJsxText(children[0])) {
    return replaceTextWhileKeepingWhitespace(
      source,
      openingEnd,
      closingStart,
      value,
    )
  }

  if (children.length === 1 && Node.isJsxExpression(children[0])) {
    const expression = children[0].getExpression()
    if (
      expression &&
      (Node.isStringLiteral(expression) ||
        expression.getKind() === SyntaxKind.NoSubstitutionTemplateLiteral)
    ) {
      return {
        start: expression.getStart(),
        end: expression.getEnd(),
        replacement: JSON.stringify(value),
      }
    }
  }

  throw new PatcherError(
    'UNSUPPORTED_TEXT_TARGET',
    `Text patches only support an empty node, one static JSX text node, or one static string expression (target "${readUIdrId(target)}").`,
  )
}

function replaceTextWhileKeepingWhitespace(
  source: string,
  start: number,
  end: number,
  value: string,
): PendingEdit {
  const current = source.slice(start, end)
  const leadingLength = current.match(/^\s*/u)?.[0].length ?? 0
  const trailingLength = current.match(/\s*$/u)?.[0].length ?? 0
  const hasNonWhitespace = leadingLength + trailingLength < current.length

  if (hasNonWhitespace) {
    return {
      start: start + leadingLength,
      end: end - trailingLength,
      replacement: formatJsxText(value),
    }
  }

  return {
    start,
    end,
    replacement: value.length === 0 ? current : formatEmptyTextBody(current, value),
  }
}

function formatEmptyTextBody(current: string, value: string): string {
  if (!current.includes('\n')) {
    return formatJsxText(value)
  }

  return `${current}${formatJsxText(value)}`
}

function formatJsxText(value: string): string {
  return /[&<>{}\r\n]/u.test(value) ? `{${JSON.stringify(value)}}` : value
}

function attributeEdit(
  source: string,
  target: UidrJsxNode,
  name: string,
  value: unknown,
): PendingEdit {
  validatePropName(name)

  if (name === UIDR_ATTRIBUTE) {
    throw new PatcherError(
      'INVALID_PROP',
      `${UIDR_ATTRIBUTE} is the stable locator and cannot be patched.`,
      { name },
    )
  }

  const opening = getOpeningNode(target)
  const attributes = opening.getAttributes()
  const existing = attributes.find(
    (candidate) =>
      Node.isJsxAttribute(candidate) &&
      candidate.getNameNode().getText() === name,
  )

  if (existing && Node.isJsxAttribute(existing)) {
    const initializer = existing.getInitializer()
    const preferredQuote = initializer
      ? preferredAttributeQuote(source.slice(initializer.getStart(), initializer.getEnd()))
      : '"'
    const formatted = formatAttributeInitializer(value, preferredQuote)

    if (formatted === null) {
      return {
        start: existing.getStart(),
        end: existing.getEnd(),
        replacement: name,
      }
    }

    if (initializer) {
      return {
        start: initializer.getStart(),
        end: initializer.getEnd(),
        replacement: formatted,
      }
    }

    return {
      start: existing.getStart(),
      end: existing.getEnd(),
      replacement: `${name}=${formatted}`,
    }
  }

  const formatted = formatAttributeInitializer(value, '"')
  const attributeText = formatted === null ? name : `${name}=${formatted}`
  const insertion = attributeInsertion(source, opening, attributes)

  return {
    start: insertion.position,
    end: insertion.position,
    replacement: insertion.prefix + attributeText,
  }
}

function validatePropName(name: string): void {
  if (
    typeof name !== 'string' ||
    !/^[A-Za-z_][A-Za-z0-9_.:-]*$/u.test(name)
  ) {
    throw new PatcherError(
      'INVALID_PROP',
      `"${String(name)}" is not a safe JSX attribute name.`,
      { name },
    )
  }
}

function preferredAttributeQuote(text: string): '"' | "'" {
  return text.startsWith("'") ? "'" : '"'
}

function formatAttributeInitializer(
  value: unknown,
  quote: '"' | "'",
): string | null {
  if (value === true) {
    return null
  }

  if (typeof value === 'string') {
    return `${quote}${escapeAttributeValue(value, quote)}${quote}`
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new PatcherError(
        'INVALID_PROP',
        'JSX property numbers must be finite.',
      )
    }
    return `{${String(value)}}`
  }

  if (typeof value === 'boolean' || value === null) {
    return `{${String(value)}}`
  }

  if (value === undefined) {
    return '{undefined}'
  }

  let serialized: string | undefined
  try {
    serialized = JSON.stringify(value)
  } catch {
    serialized = undefined
  }

  if (serialized === undefined) {
    throw new PatcherError(
      'INVALID_PROP',
      'The JSX property value must be JSON-serializable.',
    )
  }

  return `{${serialized}}`
}

function escapeAttributeValue(value: string, quote: '"' | "'"): string {
  let escaped = value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('\r', '&#13;')
    .replaceAll('\n', '&#10;')

  escaped =
    quote === '"'
      ? escaped.replaceAll('"', '&quot;')
      : escaped.replaceAll("'", '&apos;')

  return escaped
}

function attributeInsertion(
  source: string,
  opening: ReturnType<typeof getOpeningNode>,
  attributes: readonly { getStart(): number; getEnd(): number }[],
): { position: number; prefix: string } {
  const openingText = source.slice(opening.getStart(), opening.getEnd())
  const isMultiline = openingText.includes('\n')

  if (attributes.length > 0) {
    const lastAttribute = attributes[attributes.length - 1]
    if (isMultiline) {
      const indent = indentationAt(source, lastAttribute.getStart())
      return {
        position: lastAttribute.getEnd(),
        prefix: `\n${indent}`,
      }
    }

    return { position: lastAttribute.getEnd(), prefix: ' ' }
  }

  const tagName = opening.getTagNameNode()
  if (isMultiline) {
    const openingIndent = indentationAt(source, opening.getStart())
    return {
      position: tagName.getEnd(),
      prefix: `\n${openingIndent}  `,
    }
  }

  return { position: tagName.getEnd(), prefix: ' ' }
}

function indentationAt(source: string, position: number): string {
  const lineStart = source.lastIndexOf('\n', Math.max(0, position - 1)) + 1
  return source.slice(lineStart, position).match(/^[\t ]*/u)?.[0] ?? ''
}

function snapshot(
  source: string,
  range: TextRange,
  radius: number,
): ChangeSnapshot {
  const safeRadius = Math.max(0, radius)
  const snippetStart = Math.max(0, range.start - safeRadius)
  const snippetEnd = Math.min(source.length, range.end + safeRadius)

  return {
    range,
    changedText: source.slice(range.start, range.end),
    snippet: source.slice(snippetStart, snippetEnd),
    snippetRange: { start: snippetStart, end: snippetEnd },
  }
}
