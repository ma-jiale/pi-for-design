export interface UidrNode {
  id: string
  role: string
  children: string[]
  content?: Record<string, string>
}

export interface UidrDocument {
  version: string
  revision: string
  documentVersion?: string
  nodes: Record<string, UidrNode>
}

type PatchOperation =
  | { id: string; op: 'set_text'; target: string; value: string }
  | { id: string; op: 'set_class'; target: string; value: string }
  | { id: string; op: 'set_prop'; target: string; name: string; value: string }

interface Proposal {
  id: string
  baseVersion: string
  intent: string
  scope: string[]
  message: string
  operations: PatchOperation[]
}

export interface SendMessageInput {
  prompt: string
  selectedIds: string[]
  uidr: UidrDocument
}

export interface SendMessageResult {
  uidr: UidrDocument
  message: string
}

export interface ChatClient {
  connect(): Promise<UidrDocument>
  send(input: SendMessageInput): Promise<SendMessageResult>
}

function appUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`
}

function findAncestorByRole(uidr: UidrDocument, nodeId: string | undefined, role: string) {
  if (!nodeId) return undefined
  const parentById = new Map<string, string>()
  Object.values(uidr.nodes).forEach((node) => {
    node.children.forEach((childId) => parentById.set(childId, node.id))
  })

  let currentId: string | undefined = nodeId
  while (currentId) {
    if (uidr.nodes[currentId]?.role === role) return currentId
    currentId = parentById.get(currentId)
  }
  return undefined
}

function findDescendantByRole(uidr: UidrDocument, roots: string[], role: string) {
  const queue = [...roots]
  const visited = new Set<string>()

  while (queue.length > 0) {
    const id = queue.shift()
    if (!id || visited.has(id)) continue
    visited.add(id)
    const node = uidr.nodes[id]
    if (!node) continue
    if (node.role === role) return id
    queue.push(...node.children)
  }

  return undefined
}

function findNode(uidr: UidrDocument, ids: string[], fallback: string) {
  return ids.find((id) => uidr.nodes[id]) ?? (uidr.nodes[fallback] ? fallback : ids[0] ?? fallback)
}

function planLocalChange(prompt: string, selectedIds: string[], uidr: UidrDocument): Proposal {
  const requestedScope = selectedIds.length > 0 ? selectedIds : ['node_hero']
  const normalized = prompt.trim().toLowerCase()
  const heroId =
    requestedScope.find((id) => uidr.nodes[id]?.role === 'hero') ??
    findAncestorByRole(uidr, requestedScope[0], 'hero') ??
    findDescendantByRole(uidr, requestedScope, 'hero') ??
    findNode(uidr, ['node_hero', ...requestedScope], 'node_hero')
  const heroTitleId =
    findDescendantByRole(uidr, [heroId], 'heading') ??
    findNode(uidr, ['node_hero_title'], 'node_hero_title')
  const textTargetId =
    requestedScope.find((id) => ['heading', 'text'].includes(uidr.nodes[id]?.role ?? '')) ??
    findDescendantByRole(uidr, requestedScope, 'heading') ??
    findDescendantByRole(uidr, requestedScope, 'text') ??
    heroTitleId
  const heroVisualId =
    findDescendantByRole(uidr, [heroId], 'image') ??
    findNode(uidr, ['node_hero_visual'], 'node_hero_visual')
  const operations: PatchOperation[] = []
  let scope = requestedScope
  let message = 'Refined the selected area while keeping the rest of the page unchanged.'

  if (/crowded|cramped|breathing|spacing|airy|whitespace|white space/.test(normalized)) {
    scope = [heroId]
    message = 'Added more breathing room and strengthened the page hierarchy.'
    operations.push(
      { id: 'op_spacing', op: 'set_class', target: heroId, value: 'hero-shell hero-shell--airy' },
      {
        id: 'op_title_focus',
        op: 'set_class',
        target: heroTitleId,
        value: 'hero-title hero-title--focused',
      },
    )
  } else if (/green|sage|natural|fresh/.test(normalized)) {
    scope = [heroId]
    message = 'Updated the page with a fresher sage accent.'
    operations.push({
      id: 'op_accent',
      op: 'set_prop',
      target: heroVisualId,
      name: 'accent',
      value: 'sage',
    })
  } else {
    const quoted = prompt.match(/[“"]([^”"]+)[”"]/)?.[1]
    if (quoted) {
      message = `Changed the selected copy to “${quoted}”.`
      operations.push({ id: 'op_copy', op: 'set_text', target: textTargetId, value: quoted })
    } else {
      scope = [heroId]
      message = 'Increased the visual emphasis of the main heading.'
      operations.push({
        id: 'op_emphasis',
        op: 'set_class',
        target: heroTitleId,
        value: 'hero-title hero-title--focused',
      })
    }
  }

  return {
    id: `tx_${Date.now().toString(36)}`,
    baseVersion: uidr.revision ?? uidr.documentVersion ?? uidr.version,
    intent: prompt,
    scope,
    message,
    operations,
  }
}

class LocalStudioChatClient implements ChatClient {
  async connect(): Promise<UidrDocument> {
    const response = await fetch(appUrl('api/uidr'))
    if (!response.ok) throw new Error('Workspace unavailable')
    const result = (await response.json()) as UidrDocument | { uidr: UidrDocument }
    return 'uidr' in result ? result.uidr : result
  }

  async send({ prompt, selectedIds, uidr }: SendMessageInput): Promise<SendMessageResult> {
    const proposal = planLocalChange(prompt, selectedIds, uidr)
    const response = await fetch(appUrl('api/patch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: proposal.id,
        baseVersion: proposal.baseVersion,
        prompt: proposal.intent,
        restatement: proposal.message,
        scope: proposal.scope,
        operations: proposal.operations,
        acceptance: ['scope_only', 'desktop_no_overflow'],
        status: 'approved',
      }),
    })
    const result = (await response.json()) as { ok?: boolean; uidr?: UidrDocument; error?: string }
    if (!response.ok || result.ok === false) {
      throw new Error(result.error ?? 'The change could not be applied.')
    }

    return {
      uidr: result.uidr ?? (await this.connect()),
      message: proposal.message,
    }
  }
}

export const studioChatClient: ChatClient = new LocalStudioChatClient()
