import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'

interface ViewState {
  x: number
  y: number
  scale: number
}

interface PanState {
  pointerX: number
  pointerY: number
  viewX: number
  viewY: number
}

const FRAME_WIDTH = 1180
const DEFAULT_FRAME_HEIGHT = 760
const MAX_FRAME_HEIGHT = 20_000
const MIN_SCALE = 0.2
const MAX_SCALE = 1.5
const ZOOM_SENSITIVITY = 0.003

function clampScale(scale: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

function normalizeWheelDelta(delta: number, deltaMode: number) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return delta * 16
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return delta * DEFAULT_FRAME_HEIGHT
  return delta
}

interface CanvasStageProps {
  previewRevision: string
}

export function CanvasStage({ previewRevision }: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const frameHeightRef = useRef(DEFAULT_FRAME_HEIGHT)
  const [view, setView] = useState<ViewState>({ x: 100, y: 80, scale: 0.8 })
  const [panState, setPanState] = useState<PanState | null>(null)
  const [frameHeight, setFrameHeight] = useState(DEFAULT_FRAME_HEIGHT)

  const zoomAt = useCallback((pointerX: number, pointerY: number, deltaY: number) => {
    setView((current) => {
      const nextScale = clampScale(current.scale * Math.exp(-deltaY * ZOOM_SENSITIVITY))
      const ratio = nextScale / current.scale
      return {
        scale: nextScale,
        x: pointerX - (pointerX - current.x) * ratio,
        y: pointerY - (pointerY - current.y) * ratio,
      }
    })
  }, [])

  const applyWheelGesture = useCallback(
    (
      pointerX: number,
      pointerY: number,
      deltaX: number,
      deltaY: number,
      deltaMode: number,
      isPinching: boolean,
    ) => {
      const normalizedDeltaX = normalizeWheelDelta(deltaX, deltaMode)
      const normalizedDeltaY = normalizeWheelDelta(deltaY, deltaMode)

      if (isPinching) {
        zoomAt(pointerX, pointerY, normalizedDeltaY)
        return
      }

      setView((current) => ({
        ...current,
        x: current.x - normalizedDeltaX,
        y: current.y - normalizedDeltaY,
      }))
    },
    [zoomAt],
  )

  const fitPreview = useCallback(() => {
    const container = containerRef.current
    if (!container) return
    const bounds = container.getBoundingClientRect()
    const currentFrameHeight = frameHeightRef.current
    const scale = clampScale(
      Math.min((bounds.width - 120) / FRAME_WIDTH, (bounds.height - 100) / currentFrameHeight, 1),
    )
    setView({
      scale,
      x: (bounds.width - FRAME_WIDTH * scale) / 2,
      y: (bounds.height - currentFrameHeight * scale) / 2,
    })
  }, [])

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    fitPreview()
    const observer = new ResizeObserver(fitPreview)
    observer.observe(container)
    return () => observer.disconnect()
  }, [fitPreview])

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const bounds = container.getBoundingClientRect()
      applyWheelGesture(
        event.clientX - bounds.left,
        event.clientY - bounds.top,
        event.deltaX,
        event.deltaY,
        event.deltaMode,
        event.ctrlKey,
      )
    }

    container.addEventListener('wheel', onWheel, { passive: false })
    return () => container.removeEventListener('wheel', onWheel)
  }, [applyWheelGesture])

  useLayoutEffect(() => {
    if (!panState) return

    const onPointerMove = (event: PointerEvent) => {
      setView((current) => ({
        ...current,
        x: panState.viewX + event.clientX - panState.pointerX,
        y: panState.viewY + event.clientY - panState.pointerY,
      }))
    }
    const onPointerUp = () => setPanState(null)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [panState])

  useLayoutEffect(() => {
    const onPreviewMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const message = event.data as Record<string, unknown>
      if (message?.source !== 'copperplate-preview') return

      if (message.type === 'preview:ready' || message.type === 'preview:geometry') {
        const rawHeight = Number(message.contentHeight)
        if (!Number.isFinite(rawHeight)) return
        const nextHeight = Math.min(
          MAX_FRAME_HEIGHT,
          Math.max(DEFAULT_FRAME_HEIGHT, Math.ceil(rawHeight)),
        )
        frameHeightRef.current = nextHeight
        setFrameHeight((current) => (current === nextHeight ? current : nextHeight))
        return
      }

      if (message.type !== 'preview:wheel') return

      const container = containerRef.current
      const iframe = iframeRef.current
      const clientX = Number(message.clientX)
      const clientY = Number(message.clientY)
      const rawDeltaX = Number(message.deltaX)
      const rawDeltaY = Number(message.deltaY)
      const deltaMode = Number(message.deltaMode)
      if (
        !container ||
        !iframe ||
        ![clientX, clientY, rawDeltaX, rawDeltaY, deltaMode].every(Number.isFinite)
      ) {
        return
      }

      const containerBounds = container.getBoundingClientRect()
      const iframeBounds = iframe.getBoundingClientRect()
      const renderedScale = iframeBounds.width / FRAME_WIDTH
      applyWheelGesture(
        iframeBounds.left - containerBounds.left + clientX * renderedScale,
        iframeBounds.top - containerBounds.top + clientY * renderedScale,
        rawDeltaX,
        rawDeltaY,
        deltaMode,
        message.ctrlKey === true,
      )
    }

    window.addEventListener('message', onPreviewMessage)
    return () => window.removeEventListener('message', onPreviewMessage)
  }, [applyWheelGesture])

  const startPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    setPanState({
      pointerX: event.clientX,
      pointerY: event.clientY,
      viewX: view.x,
      viewY: view.y,
    })
  }

  return (
    <div
      ref={containerRef}
      className={`canvas-stage${panState ? ' is-panning' : ''}`}
      aria-label="Design canvas"
      data-scale={view.scale.toFixed(3)}
      onPointerDown={startPan}
      onDoubleClick={(event) => {
        if (event.target === event.currentTarget) fitPreview()
      }}
    >
      <div
        className="desktop-page-frame"
        data-page-height={frameHeight}
        style={{
          height: frameHeight,
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
        }}
      >
        <iframe
          ref={iframeRef}
          data-preview-frame="desktop"
          src={`${import.meta.env.BASE_URL}preview.html?frameId=desktop&breakpoint=desktop&projectVersion=${encodeURIComponent(previewRevision)}`}
          title="Desktop website preview"
          sandbox="allow-scripts allow-same-origin"
          style={{ height: frameHeight }}
        />
      </div>
    </div>
  )
}
