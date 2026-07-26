import { useCallback, useMemo } from 'react'
import {
  createShapeId,
  Tldraw,
  type Editor,
  type TLComponents,
} from 'tldraw'
import { PageFrameShapeUtil, type PageFrameShape } from './PageFrameShape'

const DESKTOP_SHAPE_ID = createShapeId('desktop-preview')
const MOBILE_SHAPE_ID = createShapeId('mobile-preview')

export const FRAME_SHAPE_IDS = {
  desktop: DESKTOP_SHAPE_ID,
  mobile: MOBILE_SHAPE_ID,
} as const

interface CanvasStageProps {
  onMount: (editor: Editor) => void
}

const components: TLComponents = {
  InFrontOfTheCanvas: null,
  OnTheCanvas: null,
}

export function CanvasStage({ onMount }: CanvasStageProps) {
  const shapeUtils = useMemo(() => [PageFrameShapeUtil], [])

  const handleMount = useCallback(
    (editor: Editor) => {
      const existingIds = new Set(editor.getCurrentPageShapes().map((shape) => shape.id))

      if (!existingIds.has(DESKTOP_SHAPE_ID)) {
        editor.createShape<PageFrameShape>({
          id: DESKTOP_SHAPE_ID,
          type: 'page-frame',
          x: 120,
          y: 110,
          isLocked: true,
          props: {
            w: 1180,
            h: 802,
            frameId: 'desktop',
            label: 'Desktop',
            breakpoint: 'desktop',
            viewportWidth: 1180,
            viewportHeight: 760,
          },
        })
      }

      if (!existingIds.has(MOBILE_SHAPE_ID)) {
        editor.createShape<PageFrameShape>({
          id: MOBILE_SHAPE_ID,
          type: 'page-frame',
          x: 1390,
          y: 68,
          isLocked: true,
          props: {
            w: 390,
            h: 886,
            frameId: 'mobile',
            label: 'Mobile',
            breakpoint: 'mobile',
            viewportWidth: 390,
            viewportHeight: 844,
          },
        })
      }

      editor.zoomToFit()

      onMount(editor)
    },
    [onMount],
  )

  return (
    <div className="canvas-stage" aria-label="Copperplate design canvas">
      <Tldraw
        autoFocus
        hideUi
        shapeUtils={shapeUtils}
        components={components}
        onMount={handleMount}
      />
    </div>
  )
}
