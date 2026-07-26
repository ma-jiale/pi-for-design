import {
  BaseBoxShapeUtil,
  HTMLContainer,
  T,
  type TLBaseShape,
} from 'tldraw'

export type PreviewBreakpoint = 'desktop' | 'mobile'

export type PageFrameShape = TLBaseShape<
  'page-frame',
  {
    w: number
    h: number
    frameId: string
    label: string
    breakpoint: PreviewBreakpoint
    viewportWidth: number
    viewportHeight: number
  }
>

const FRAME_CHROME_HEIGHT = 42

export class PageFrameShapeUtil extends BaseBoxShapeUtil<PageFrameShape> {
  static override type = 'page-frame' as const

  static override props = {
    w: T.number,
    h: T.number,
    frameId: T.string,
    label: T.string,
    breakpoint: T.literalEnum('desktop', 'mobile'),
    viewportWidth: T.number,
    viewportHeight: T.number,
  }

  override getDefaultProps(): PageFrameShape['props'] {
    return {
      w: 1180,
      h: 802,
      frameId: 'desktop',
      label: 'Desktop',
      breakpoint: 'desktop',
      viewportWidth: 1180,
      viewportHeight: 760,
    }
  }

  override canResize() {
    return false
  }

  override canEdit() {
    return false
  }

  override component(shape: PageFrameShape) {
    const { frameId, label, breakpoint, viewportWidth, viewportHeight } = shape.props
    const previewUrl = `${import.meta.env.BASE_URL}preview.html?frameId=${encodeURIComponent(frameId)}&breakpoint=${breakpoint}`

    return (
      <HTMLContainer
        className="page-frame-shape"
        style={{
          width: shape.props.w,
          height: shape.props.h,
        }}
      >
        <div className="page-frame-chrome" style={{ height: FRAME_CHROME_HEIGHT }}>
          <div className="page-frame-title">
            <span className={`device-mark device-mark--${breakpoint}`} aria-hidden="true" />
            <span>{label}</span>
            <span className="page-frame-dimensions">
              {viewportWidth} × {viewportHeight}
            </span>
          </div>
          <div className="page-frame-live">
            <span /> Vite preview
          </div>
        </div>
        <iframe
          key={previewUrl}
          data-preview-frame={frameId}
          className="page-frame-iframe"
          src={previewUrl}
          title={`${label} website preview`}
          style={{ width: viewportWidth, height: viewportHeight }}
          sandbox="allow-scripts allow-same-origin"
        />
      </HTMLContainer>
    )
  }

  override indicator(shape: PageFrameShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={16} />
  }
}

export const PAGE_FRAME_CHROME_HEIGHT = FRAME_CHROME_HEIGHT
