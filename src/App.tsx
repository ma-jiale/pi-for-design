import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleDot,
  Code2,
  Download,
  Hand,
  History,
  Layers3,
  Maximize2,
  MessageSquareText,
  Monitor,
  MousePointer2,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  StickyNote,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useValue, type Editor } from 'tldraw'
import { CanvasStage, FRAME_SHAPE_IDS } from './canvas/CanvasStage'
import { PAGE_FRAME_CHROME_HEIGHT } from './canvas/PageFrameShape'
import { IconButton } from './components/IconButton'

type Breakpoint = 'desktop' | 'mobile'

interface UidrNode {
  id: string
  role: string
  tag?: string
  name?: string
  label?: string
  children: string[]
  content?: Record<string, string>
  style?: Record<string, unknown>
  props?: Record<string, string>
  source?: {
    file: string
    line?: number
  }
}

interface UidrDocument {
  version: string
  revision: string
  documentVersion?: string
  pages: Array<{ id: string; route: string; root: string }>
  nodes: Record<string, UidrNode>
  tokens?: Record<string, string>
}

interface ElementRect {
  nodeId: string
  x: number
  y: number
  width: number
  height: number
}

interface CanvasRect extends ElementRect {
  frameId: Breakpoint
  canvasX: number
  canvasY: number
}

interface PreviewReport {
  frameId: Breakpoint
  breakpoint: Breakpoint
  viewport?: { width: number; height: number }
  overflow?: {
    horizontal?: boolean
    vertical?: boolean
    hasHorizontalOverflow?: boolean
    hasVerticalOverflow?: boolean
  }
  nodeIds?: string[]
  elements?: ElementRect[]
}

type PatchOperation =
  | { id: string; op: 'set_text'; target: string; value: string; summary: string }
  | { id: string; op: 'set_class'; target: string; value: string; summary: string }
  | { id: string; op: 'set_prop'; target: string; name: string; value: string; summary: string }

interface Proposal {
  id: string
  baseVersion: string
  intent: string
  scope: string[]
  restatement: string
  operations: PatchOperation[]
  acceptance: string[]
  status: 'proposed' | 'applying' | 'applied' | 'rejected' | 'failed'
}

interface VersionEntry {
  id: string
  label: string
  detail: string
  time: string
  active: boolean
}

type ToastTone = 'info' | 'success' | 'error'

interface ToastState {
  id: number
  message: string
  tone: ToastTone
}

const INITIAL_VERSIONS: VersionEntry[] = [
  {
    id: 'v1',
    label: 'Initial direction',
    detail: 'Generated from UIDR 0.1',
    time: 'Now',
    active: true,
  },
]

const LAYER_ICONS: Record<string, string> = {
  page: '◇',
  navbar: '⌁',
  hero: '◫',
  section: '▤',
  text: 'T',
  button: '▣',
  image: '◉',
  card: '▱',
}

const COMPOSER_MAX_HEIGHT = 120

function findDescendantByRole(uidr: UidrDocument | null, roots: string[], role: string) {
  if (!uidr) return undefined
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

function findAncestorByRole(uidr: UidrDocument | null, nodeId: string | undefined, role: string) {
  if (!uidr || !nodeId) return undefined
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

function findNode(uidr: UidrDocument | null, ids: string[], fallback: string) {
  if (!uidr) return fallback
  return ids.find((id) => uidr.nodes[id]) ?? (uidr.nodes[fallback] ? fallback : ids[0] ?? fallback)
}

function createProposal(prompt: string, selectedIds: string[], uidr: UidrDocument): Proposal {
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
  let restatement =
    'Strengthen the visual hierarchy of the current selection while keeping content, structure, and everything outside the scope unchanged.'

  if (/crowded|cramped|breathing|spacing|airy|whitespace|white space/.test(normalized)) {
    scope = [heroId]
    restatement =
      "Increase the hero's vertical whitespace and element spacing, de-emphasizing secondary info — no copy changes, nothing outside the scope is touched."
    operations.push({
      id: 'op_spacing',
      op: 'set_class',
      target: heroId,
      value: 'hero-shell hero-shell--airy',
      summary: 'Increase hero whitespace and content spacing',
    })
    operations.push({
      id: 'op_title_focus',
      op: 'set_class',
      target: heroTitleId,
      value: 'hero-title hero-title--focused',
      summary: 'Tighten the title measure for a clearer focal point',
    })
  } else if (/green|sage|natural|fresh/.test(normalized)) {
    scope = [heroId]
    restatement =
      "Switch the hero visual's accent color to sage green, keeping the copper brand color and the current layout."
    operations.push({
      id: 'op_accent',
      op: 'set_prop',
      target: heroVisualId,
      name: 'accent',
      value: 'sage',
      summary: 'Switch the hero visual accent to sage',
    })
  } else {
    const quoted = prompt.match(/[“"]([^”"]+)[”"]/)?.[1]
    if (quoted) {
      restatement = `Change only the selected copy to "${quoted}", keeping typography, colors, and everything else unchanged.`
      operations.push({
        id: 'op_copy',
        op: 'set_text',
        target: textTargetId,
        value: quoted,
        summary: `Replace the headline copy with "${quoted}"`,
      })
    } else {
      scope = [heroId]
      operations.push({
        id: 'op_emphasis',
        op: 'set_class',
        target: heroTitleId,
        value: 'hero-title hero-title--focused',
        summary: 'Raise the title contrast and visual weight',
      })
    }
  }

  return {
    id: `tx_${Date.now().toString(36)}`,
    baseVersion: uidr.revision ?? uidr.documentVersion ?? uidr.version,
    intent: prompt,
    scope,
    restatement,
    operations,
    acceptance: ['scope_only', 'no_overflow@390px', 'desktop_mobile_regression'],
    status: 'proposed',
  }
}

function timeLabel() {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())
}

function versionLabel(restatement: string) {
  return restatement.split(/[,.—;]/)[0]?.trim() || restatement
}

function previewPass(report: PreviewReport | undefined) {
  return (
    report?.overflow?.horizontal === false ||
    report?.overflow?.hasHorizontalOverflow === false
  )
}

function sameNodeIds(left: string[], right: string[]) {
  return left.length === right.length && left.every((nodeId) => right.includes(nodeId))
}

function appUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`
}

function nodeDisplayName(node: UidrNode | undefined, fallback: string) {
  return node?.label ?? node?.name ?? node?.role ?? fallback
}

export function App() {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [uidr, setUidr] = useState<UidrDocument | null>(null)
  const [apiReady, setApiReady] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>(['node_hero'])
  const [mappedRects, setMappedRects] = useState<CanvasRect[]>([])
  const [previewReports, setPreviewReports] = useState<Partial<Record<Breakpoint, PreviewReport>>>({})
  const [prompt, setPrompt] = useState('')
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [approvedOperations, setApprovedOperations] = useState<Set<string>>(new Set())
  const [versions, setVersions] = useState<VersionEntry[]>(INITIAL_VERSIONS)
  const [activeTool, setActiveTool] = useState<'select' | 'hand'>('select')
  const [rightTab, setRightTab] = useState<'review' | 'inspect'>('review')
  const [leftTab, setLeftTab] = useState<'layers' | 'history'>('layers')
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set())
  const [layerQuery, setLayerQuery] = useState('')
  const [toast, setToast] = useState<ToastState | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const selectedIdsRef = useRef(selectedIds)
  const toastTimerRef = useRef<number | undefined>(undefined)
  const toastIdRef = useRef(0)

  const zoomPercent = useValue(
    'zoom level',
    () => Math.round((editor?.getZoomLevel() ?? 1) * 100),
    [editor],
  )

  const showToast = useCallback((message: string, tone: ToastTone = 'info', duration = 3200) => {
    window.clearTimeout(toastTimerRef.current)
    const id = ++toastIdRef.current
    setToast({ id, message, tone })
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current))
    }, duration)
  }, [])

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), [])

  const loadUidr = useCallback(async () => {
    try {
      const response = await fetch(appUrl('api/uidr'))
      if (!response.ok) throw new Error(`UIDR request failed: ${response.status}`)
      const result = (await response.json()) as UidrDocument | { uidr: UidrDocument }
      const next = 'uidr' in result ? result.uidr : result
      setUidr(next)
      setApiReady(true)
    } catch {
      setApiReady(false)
      showToast('Dev API is not reachable yet; it connects automatically once Vite is running.', 'error', 5000)
    }
  }, [showToast])

  useEffect(() => {
    void loadUidr()
  }, [loadUidr])

  const broadcastSelection = useCallback((nodeIds: string[]) => {
    document.querySelectorAll<HTMLIFrameElement>('iframe[data-preview-frame]').forEach((frame) => {
      frame.contentWindow?.postMessage(
        {
          source: 'copperplate-studio',
          type: 'selection',
          nodeIds,
        },
        window.location.origin,
      )
    })
  }, [])

  const broadcastHover = useCallback((nodeIds: string[]) => {
    document.querySelectorAll<HTMLIFrameElement>('iframe[data-preview-frame]').forEach((frame) => {
      frame.contentWindow?.postMessage(
        {
          source: 'copperplate-studio',
          type: 'preview:hover',
          nodeIds,
        },
        window.location.origin,
      )
    })
  }, [])

  useEffect(() => {
    broadcastSelection(selectedIds)
  }, [broadcastSelection, selectedIds])

  useLayoutEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const message = event.data as Record<string, unknown>
      if (message?.source !== 'copperplate-preview') return

      const payload = {
        ...message,
        ...((message.payload as Record<string, unknown> | undefined) ?? {}),
      } as unknown as PreviewReport
      const frameId = (payload.frameId ?? message.frameId) as Breakpoint | undefined
      if (!frameId || !['desktop', 'mobile'].includes(frameId)) return

      setPreviewReports((current) => ({
        ...current,
        [frameId]: { ...payload, frameId, breakpoint: payload.breakpoint ?? frameId },
      }))

      if (message.type === 'preview:ready') {
        broadcastSelection(selectedIdsRef.current)
      }

      const nodeIds = (payload.nodeIds ?? message.nodeIds) as string[] | undefined
      const isSelectionMessage =
        message.type === 'selection' || message.type === 'preview:selection'
      const isGeometryOnly = ['render', 'resize', 'scroll'].includes(String(message.reason))

      if (isSelectionMessage && !isGeometryOnly) {
        const nextNodeIds = nodeIds ?? []
        selectedIdsRef.current = nextNodeIds
        setSelectedIds(nextNodeIds)
        setRightTab('review')

        if (nextNodeIds.length === 0) {
          setMappedRects([])
          return
        }
      }

      if (
        isSelectionMessage &&
        nodeIds &&
        nodeIds.length > 0 &&
        sameNodeIds(nodeIds, selectedIdsRef.current)
      ) {
        const shapeId = FRAME_SHAPE_IDS[frameId]
        const shape = editor?.getShape(shapeId)
        const rawElements = (payload.elements ?? message.elements ?? []) as Array<
          ElementRect | { nodeId: string; rect: Omit<ElementRect, 'nodeId'> }
        >
        const elements = rawElements.map((element) =>
          'rect' in element ? { nodeId: element.nodeId, ...element.rect } : element,
        )
        if (shape) {
          setMappedRects(
            elements.map((rect) => ({
              ...rect,
              frameId,
              canvasX: shape.x + rect.x,
              canvasY: shape.y + PAGE_FRAME_CHROME_HEIGHT + rect.y,
            })),
          )
        }
      }
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [broadcastSelection, editor])

  useEffect(() => {
    if (!editor) return
    editor.setCurrentTool(activeTool === 'hand' ? 'hand' : 'select')
  }, [activeTool, editor])

  useEffect(() => {
    const element = composerRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, COMPOSER_MAX_HEIGHT)}px`
  }, [prompt])

  const selectedNodes = useMemo(
    () => selectedIds.map((id) => uidr?.nodes[id]).filter((node): node is UidrNode => Boolean(node)),
    [selectedIds, uidr],
  )

  const layerMatches = useMemo(() => {
    if (!uidr) return null
    const query = layerQuery.trim().toLowerCase()
    if (!query) return null
    return Object.values(uidr.nodes).filter((node) =>
      [node.label, node.name, node.role, node.id].some((value) =>
        value?.toLowerCase().includes(query),
      ),
    )
  }, [layerQuery, uidr])

  const submitIntent = useCallback(() => {
    if (!uidr || !apiReady || !prompt.trim()) return
    const nextProposal = createProposal(prompt, selectedIds, uidr)
    setProposal(nextProposal)
    setApprovedOperations(new Set(nextProposal.operations.map((operation) => operation.id)))
    setRightTab('review')
  }, [apiReady, prompt, selectedIds, uidr])

  const applyProposal = useCallback(async () => {
    if (!proposal || approvedOperations.size === 0) return
    const operations = proposal.operations.map(({ summary: _summary, ...operation }) => operation)
    const approvedOperationIds = proposal.operations
      .filter((operation) => approvedOperations.has(operation.id))
      .map((operation) => operation.id)
    const rejectedOperationIds = proposal.operations
      .filter((operation) => !approvedOperations.has(operation.id))
      .map((operation) => operation.id)
    const isPartial = approvedOperationIds.length < proposal.operations.length

    setProposal((current) => (current ? { ...current, status: 'applying' } : current))

    try {
      const response = await fetch(appUrl('api/patch'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: proposal.id,
          baseVersion: proposal.baseVersion,
          prompt: proposal.intent,
          restatement: proposal.restatement,
          scope: proposal.scope,
          operations,
          acceptance: proposal.acceptance,
          status: isPartial ? 'partially_approved' : 'approved',
          approval: isPartial
            ? { approvedOperationIds, rejectedOperationIds }
            : undefined,
        }),
      })
      const result = (await response.json()) as {
        ok?: boolean
        uidr?: UidrDocument
        version?: string
        error?: string
      }
      if (!response.ok || result.ok === false) {
        throw new Error(result.error ?? 'Patch rejected')
      }

      if (result.uidr) setUidr(result.uidr)
      else await loadUidr()

      setProposal((current) => (current ? { ...current, status: 'applied' } : current))
      setVersions((current) => [
        ...current.map((version) => ({ ...version, active: false })),
        {
          id: result.version ?? `v${current.length + 1}`,
          label: versionLabel(proposal.restatement),
          detail: `${approvedOperationIds.length}/${proposal.operations.length} operations accepted`,
          time: timeLabel(),
          active: true,
        },
      ])
      showToast('Transaction applied; desktop and mobile previews are re-validating.', 'success')
    } catch (error) {
      setProposal((current) => (current ? { ...current, status: 'failed' } : current))
      showToast(error instanceof Error ? error.message : 'Failed to apply the transaction', 'error', 6000)
    }
  }, [approvedOperations, loadUidr, proposal, showToast])

  const rejectProposal = useCallback(() => {
    setProposal((current) => (current ? { ...current, status: 'rejected' } : current))
    showToast('Proposal rejected — source code and UIDR are unchanged.', 'info', 2500)
  }, [showToast])

  const resetPreview = useCallback(async () => {
    try {
      const response = await fetch(appUrl('api/reset'), { method: 'POST' })
      if (!response.ok) throw new Error('Reset failed')
      const result = (await response.json()) as { uidr?: UidrDocument }
      if (result.uidr) setUidr(result.uidr)
      else await loadUidr()
      setProposal(null)
      setVersions(INITIAL_VERSIONS)
      showToast('Restored the initial UIDR and generated source.', 'success', 2600)
    } catch {
      showToast('Reset failed: the dev API is not connected.', 'error')
    }
  }, [loadUidr, showToast])

  const exportSource = useCallback(async () => {
    setIsExporting(true)
    try {
      const response = await fetch(appUrl('api/export'))
      if (!response.ok) throw new Error('Source export failed')
      const archive = await response.blob()
      const url = URL.createObjectURL(archive)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'morrow-coffee-source.zip'
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      showToast('Full React/Vite source exported.', 'success', 2600)
    } catch {
      showToast('Source export failed: the dev API is not connected.', 'error')
    } finally {
      setIsExporting(false)
    }
  }, [showToast])

  const selectNode = useCallback(
    (nodeId: string) => {
      selectedIdsRef.current = [nodeId]
      setSelectedIds([nodeId])
      broadcastSelection([nodeId])
    },
    [broadcastSelection],
  )

  const toggleCollapsed = useCallback((nodeId: string) => {
    setCollapsedIds((current) => {
      const next = new Set(current)
      if (next.has(nodeId)) next.delete(nodeId)
      else next.add(nodeId)
      return next
    })
  }, [])

  const renderLayerRow = useCallback(
    (node: UidrNode, depth: number, options?: { collapsible?: boolean }) => {
      const selected = selectedIds.includes(node.id)
      const collapsible = options?.collapsible !== false && node.children.length > 0
      const collapsed = collapsedIds.has(node.id)

      return (
        <div
          className={`layer-row${selected ? ' is-selected' : ''}`}
          style={{ paddingLeft: 8 + depth * 16 }}
        >
          {collapsible ? (
            <button
              type="button"
              className={`layer-toggle${collapsed ? ' is-collapsed' : ''}`}
              aria-label={collapsed ? 'Expand layer' : 'Collapse layer'}
              aria-expanded={!collapsed}
              onClick={(event) => {
                event.stopPropagation()
                toggleCollapsed(node.id)
              }}
            >
              <ChevronDown size={12} />
            </button>
          ) : (
            <span className="layer-spacer" />
          )}
          <button
            type="button"
            className="layer-select"
            onClick={() => selectNode(node.id)}
            onMouseEnter={() => broadcastHover([node.id])}
            onMouseLeave={() => broadcastHover([])}
          >
            <span className="layer-role" aria-hidden="true">
              {LAYER_ICONS[node.role] ?? '□'}
            </span>
            <span>{nodeDisplayName(node, node.id)}</span>
          </button>
        </div>
      )
    },
    [broadcastHover, collapsedIds, selectNode, selectedIds, toggleCollapsed],
  )

  const renderLayer = useCallback(
    (nodeId: string, depth = 0): React.ReactNode => {
      const node = uidr?.nodes[nodeId]
      if (!node) return null
      const collapsed = collapsedIds.has(nodeId)

      return (
        <div key={nodeId}>
          {renderLayerRow(node, depth)}
          {!collapsed && node.children.map((child) => renderLayer(child, depth + 1))}
        </div>
      )
    },
    [collapsedIds, renderLayerRow, uidr],
  )

  const rootId = uidr?.pages[0]?.root
  const desktopPass = previewPass(previewReports.desktop)
  const mobilePass = previewPass(previewReports.mobile)
  const canApply = proposal?.status === 'proposed' && approvedOperations.size > 0
  const previewsReady = Boolean(previewReports.desktop && previewReports.mobile)
  const composerDisabled = !uidr || !apiReady

  return (
    <main className="app-shell" data-canvas-tool={activeTool}>
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            C
          </div>
          <div>
            <div className="brand-name">Copperplate</div>
            <div className="brand-stage">Phase 1 · M0</div>
          </div>
        </div>

        <div className="project-switcher">
          <span className="project-dot" />
          <span>Aster Coffee — Landing</span>
          <ChevronDown size={13} />
        </div>

        <div className="topbar-center">
          <IconButton label="Reset to initial version" onClick={() => void resetPreview()}>
            <RotateCcw size={15} />
          </IconButton>
          <span className="topbar-divider" />
          <div className={`sync-badge${uidr && previewsReady ? ' is-ready' : ' is-pending'}`}>
            <ShieldCheck size={14} />
            {uidr && previewsReady ? 'UIDR synced' : uidr ? 'Connecting previews' : 'Loading UIDR'}
          </div>
        </div>

        <div className="topbar-actions">
          <button type="button" className="secondary-button" onClick={() => setRightTab('inspect')}>
            <Code2 size={15} /> Inspect
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={isExporting}
            onClick={() => void exportSource()}
          >
            {isExporting ? <span className="button-spinner" /> : <Download size={15} />}
            Export source
          </button>
        </div>
      </header>

      <aside className="left-sidebar">
        <div className="sidebar-tabs" role="tablist" aria-label="Left panel">
          <button
            type="button"
            className={leftTab === 'layers' ? 'is-active' : ''}
            role="tab"
            aria-selected={leftTab === 'layers'}
            onClick={() => setLeftTab('layers')}
          >
            <Layers3 size={15} /> Layers
          </button>
          <button
            type="button"
            className={leftTab === 'history' ? 'is-active' : ''}
            role="tab"
            aria-selected={leftTab === 'history'}
            onClick={() => setLeftTab('history')}
          >
            <History size={15} /> History
          </button>
        </div>

        {leftTab === 'layers' ? (
          <>
            <div className="sidebar-search">
              <Search size={14} />
              <input
                aria-label="Search layers"
                placeholder="Search layers"
                value={layerQuery}
                onChange={(event) => setLayerQuery(event.target.value)}
              />
              {layerQuery && (
                <button
                  type="button"
                  className="sidebar-search-clear"
                  aria-label="Clear layer search"
                  onClick={() => setLayerQuery('')}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="sidebar-section-label">
              <span>Page /</span>
            </div>
            <div className="layer-tree">
              {!uidr ? (
                <div className="skeleton-list" />
              ) : layerMatches ? (
                layerMatches.length > 0 ? (
                  layerMatches.map((node) => (
                    <div key={node.id}>{renderLayerRow(node, 0, { collapsible: false })}</div>
                  ))
                ) : (
                  <div className="layer-empty">No layers match “{layerQuery.trim()}”</div>
                )
              ) : rootId ? (
                renderLayer(rootId)
              ) : (
                <div className="skeleton-list" />
              )}
            </div>
            <div className="sidebar-footer-card">
              <div className="sidebar-footer-icon">
                <CircleDot size={15} />
              </div>
              <div>
                <strong>Stable mapping</strong>
                <span>{Object.keys(uidr?.nodes ?? {}).length} UIDR nodes connected</span>
              </div>
              <Check size={15} />
            </div>
          </>
        ) : (
          <div className="history-list">
            <div className="history-line" aria-hidden="true" />
            {versions.map((version, index) => {
              const isInitial = index === 0
              return (
                <button
                  type="button"
                  className={`history-item${version.active ? ' is-active' : ''}`}
                  key={version.id}
                  disabled={!isInitial}
                  title={isInitial ? 'Restore the initial version' : 'Version rollback coming in M1'}
                  onClick={isInitial ? () => void resetPreview() : undefined}
                >
                  <span className="history-node">{version.active ? <Check size={11} /> : index + 1}</span>
                  <span className="history-copy">
                    <strong>{version.label}</strong>
                    <small>{version.detail}</small>
                  </span>
                  <time>{version.time}</time>
                </button>
              )
            })}
          </div>
        )}
      </aside>

      <section className="workspace">
        <CanvasStage onMount={setEditor} />

        <div className="canvas-tools" role="toolbar" aria-label="Canvas tools">
          <IconButton label="Select" active={activeTool === 'select'} onClick={() => setActiveTool('select')}>
            <MousePointer2 size={17} />
          </IconButton>
          <IconButton label="Pan" active={activeTool === 'hand'} onClick={() => setActiveTool('hand')}>
            <Hand size={17} />
          </IconButton>
          <span />
          <IconButton
            label="Sticky note (M2)"
            onClick={() => showToast('Sticky notes and arrow annotations arrive in M2.', 'info')}
          >
            <StickyNote size={17} />
          </IconButton>
          <IconButton
            label="Arrow (M2)"
            onClick={() => showToast('Sticky notes and arrow annotations arrive in M2.', 'info')}
          >
            <ArrowUpRight size={17} />
          </IconButton>
        </div>

        <div className="zoom-tools">
          <IconButton label="Zoom out" onClick={() => editor?.zoomOut()}>
            <ZoomOut size={16} />
          </IconButton>
          <button type="button" className="zoom-value" onClick={() => editor?.resetZoom()}>
            {zoomPercent}%
          </button>
          <IconButton label="Zoom in" onClick={() => editor?.zoomIn()}>
            <ZoomIn size={16} />
          </IconButton>
          <IconButton label="Zoom to fit" onClick={() => editor?.zoomToFit()}>
            <Maximize2 size={15} />
          </IconButton>
        </div>

        <div className="viewport-legend">
          <span>
            <Monitor size={14} /> Desktop 1180
          </span>
          <span>
            <Smartphone size={14} /> Mobile 390
          </span>
          <span className={desktopPass && mobilePass ? 'is-pass' : ''}>
            <ShieldCheck size={14} /> {desktopPass && mobilePass ? 'No overflow' : 'Checking'}
          </span>
        </div>

        <div className="assistant-composer">
          <div className="assistant-avatar">
            <Sparkles size={17} />
          </div>
          <div className="composer-main">
            <div className="composer-context">
              {apiReady ? (
                <>
                  Editing{' '}
                  <strong>{nodeDisplayName(selectedNodes[0], 'select a region')}</strong>
                  {selectedIds.length > 1 ? ` +${selectedIds.length - 1}` : ''}
                  <span>Scope locked</span>
                </>
              ) : (
                <span className="composer-offline">Dev API offline — start Vite to enable editing</span>
              )}
            </div>
            <textarea
              ref={composerRef}
              rows={1}
              value={prompt}
              disabled={composerDisabled}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  submitIntent()
                }
              }}
              placeholder="e.g. Too crowded — give the title more breathing room"
              aria-label="Design intent"
            />
          </div>
          <button
            type="button"
            className="send-button"
            aria-label="Submit design intent"
            onClick={submitIntent}
            disabled={composerDisabled || !prompt.trim()}
          >
            <Send size={17} />
          </button>
        </div>
      </section>

      <aside className="right-sidebar">
        <div className="right-tabs" role="tablist" aria-label="Review and inspect">
          <button
            type="button"
            className={rightTab === 'review' ? 'is-active' : ''}
            role="tab"
            aria-selected={rightTab === 'review'}
            onClick={() => setRightTab('review')}
          >
            Review
            {proposal?.status === 'proposed' && <span>1</span>}
          </button>
          <button
            type="button"
            className={rightTab === 'inspect' ? 'is-active' : ''}
            role="tab"
            aria-selected={rightTab === 'inspect'}
            onClick={() => setRightTab('inspect')}
          >
            Inspect
          </button>
        </div>

        {rightTab === 'review' ? (
          <div className="right-scroll">
            <section className="selection-card">
              <div className="panel-heading">
                <div>
                  <small>ACTIVE SCOPE</small>
                  <h2>{nodeDisplayName(selectedNodes[0], 'No selection')}</h2>
                </div>
                <span className="scope-lock">Locked</span>
              </div>
              <div className="selection-path">
                Page <span>/</span> {selectedNodes[0]?.role ?? '—'}
              </div>
              <div className="selection-meta-grid">
                <div>
                  <small>UIDR</small>
                  <code>{selectedIds[0] ?? '—'}</code>
                </div>
                <div>
                  <small>Canvas position</small>
                  <code>
                    {mappedRects[0]
                      ? `${Math.round(mappedRects[0].canvasX)}, ${Math.round(mappedRects[0].canvasY)}`
                      : 'Select in preview'}
                  </code>
                </div>
              </div>
            </section>

            {proposal ? (
              <section className={`proposal-card proposal-card--${proposal.status}`}>
                <div className="proposal-eyebrow">
                  <span className="agent-spark">
                    <Sparkles size={13} />
                  </span>
                  Copperplate proposal
                  <span className="proposal-status">{proposal.status.replace('_', ' ')}</span>
                </div>
                <h3>I understood this as:</h3>
                <p className="restatement">{proposal.restatement}</p>

                <div className="operation-heading">
                  <span>Proposed operations</span>
                  <small>
                    {approvedOperations.size}/{proposal.operations.length} selected
                  </small>
                </div>
                <div className="operation-list">
                  {proposal.operations.map((operation) => {
                    const checked = approvedOperations.has(operation.id)
                    const targetNode = uidr?.nodes[operation.target]
                    return (
                      <label
                        className={checked ? 'is-checked' : ''}
                        key={operation.id}
                        onMouseEnter={() => broadcastHover([operation.target])}
                        onMouseLeave={() => broadcastHover([])}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={proposal.status !== 'proposed'}
                          onChange={() => {
                            setApprovedOperations((current) => {
                              const next = new Set(current)
                              if (next.has(operation.id)) next.delete(operation.id)
                              else next.add(operation.id)
                              return next
                            })
                          }}
                        />
                        <span className="operation-check">{checked && <Check size={12} />}</span>
                        <span>
                          <strong>{operation.summary}</strong>
                          <span
                            className="operation-target"
                            data-target={operation.target}
                            title={operation.target}
                          >
                            {nodeDisplayName(targetNode, operation.target)}
                          </span>
                        </span>
                      </label>
                    )
                  })}
                </div>

                <div className="acceptance-list">
                  <span>
                    <ShieldCheck size={13} /> Scope only
                  </span>
                  <span className={mobilePass ? 'is-pass' : ''}>
                    <Smartphone size={13} /> Mobile 390
                  </span>
                  <span className={desktopPass ? 'is-pass' : ''}>
                    <Monitor size={13} /> Desktop 1180
                  </span>
                </div>

                {proposal.status === 'proposed' || proposal.status === 'applying' ? (
                  <div className="proposal-actions">
                    <button
                      type="button"
                      className="reject-button"
                      disabled={proposal.status === 'applying'}
                      onClick={rejectProposal}
                    >
                      <X size={15} /> Reject
                    </button>
                    <button
                      type="button"
                      className="approve-button"
                      disabled={!canApply}
                      onClick={() => void applyProposal()}
                    >
                      {proposal.status === 'applying' ? (
                        <span className="button-spinner" />
                      ) : (
                        <Check size={15} />
                      )}
                      Apply selected
                    </button>
                  </div>
                ) : (
                  <div className="proposal-result">
                    {proposal.status === 'applied' ? <Check size={15} /> : <X size={15} />}
                    {proposal.status === 'applied'
                      ? 'Applied as a local, reviewable transaction.'
                      : proposal.status === 'rejected'
                        ? 'Rejected without changing the document.'
                        : 'Transaction failed validation.'}
                  </div>
                )}
              </section>
            ) : (
              <section className="empty-proposal">
                <div className="empty-orbit">
                  <MessageSquareText size={22} />
                </div>
                <h3>Direct the AI on the canvas</h3>
                <p>Select an element in either preview, then describe the change. Copperplate will restate it before touching code.</p>
                <button type="button" onClick={() => composerRef.current?.focus()}>
                  Write an instruction
                </button>
              </section>
            )}
          </div>
        ) : (
          <div className="right-scroll inspector-panel">
            <section>
              <div className="panel-heading">
                <div>
                  <small>SEMANTIC NODE</small>
                  <h2>{selectedNodes[0]?.role ?? 'No selection'}</h2>
                </div>
                <code>UIDR 0.1</code>
              </div>
              <dl className="property-list">
                <div>
                  <dt>Stable ID</dt>
                  <dd>{selectedIds[0] ?? '—'}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{selectedNodes[0]?.role ?? '—'}</dd>
                </div>
                <div>
                  <dt>Children</dt>
                  <dd>{selectedNodes[0]?.children.length ?? 0}</dd>
                </div>
                <div>
                  <dt>Source</dt>
                  <dd>{selectedNodes[0]?.source?.file ?? 'GeneratedPage.tsx'}</dd>
                </div>
              </dl>
            </section>

            <section>
              <div className="section-title-row">
                <h3>Viewport bridge</h3>
                <span>postMessage</span>
              </div>
              {(['desktop', 'mobile'] as const).map((breakpoint) => {
                const report = previewReports[breakpoint]
                return (
                  <div className="bridge-row" key={breakpoint}>
                    {breakpoint === 'desktop' ? <Monitor size={16} /> : <Smartphone size={16} />}
                    <div>
                      <strong>{breakpoint}</strong>
                      <small>
                        {report?.viewport ? `${report.viewport.width} × ${report.viewport.height}` : 'Awaiting frame'}
                      </small>
                    </div>
                    <span className={previewPass(report) ? 'is-pass' : ''}>
                      {previewPass(report) ? 'Pass' : '…'}
                    </span>
                  </div>
                )
              })}
            </section>

            <section>
              <div className="section-title-row">
                <h3>Canvas mapping</h3>
                <span>{mappedRects.length} hit</span>
              </div>
              <pre className="mapping-code">
                {mappedRects[0]
                  ? JSON.stringify(
                      {
                        uidr: mappedRects[0].nodeId,
                        frame: mappedRects[0].frameId,
                        canvas: {
                          x: Math.round(mappedRects[0].canvasX),
                          y: Math.round(mappedRects[0].canvasY),
                          w: Math.round(mappedRects[0].width),
                          h: Math.round(mappedRects[0].height),
                        },
                      },
                      null,
                      2,
                    )
                  : '// Click an element inside a preview'}
              </pre>
            </section>
          </div>
        )}
      </aside>

      {toast && (
        <div className={`toast toast--${toast.tone}`} role="status" aria-live="polite">
          {toast.message}
        </div>
      )}
    </main>
  )
}
