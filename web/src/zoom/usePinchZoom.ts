import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { blockAnchor, keepPositionOnResize, textAnchor, type Anchor } from './anchor'
import { attachPinchZoom, scrollToFocus } from './pinchGesture'
import { clampScale, scaleAfterResize, zoomLimits, type ZoomLimits } from './zoomMath'

/**
 * How content uses the screen width:
 * - `natural`: its own width, shown at 100% (sheets).
 * - `fit`: its own width, scaled down to fit the screen (converted documents).
 * - `fill`: laid out exactly as wide as the screen (PDF pages, slides).
 * - `wrap`: re-wraps at every size, so enlarged text never needs sideways scrolling (plain text).
 */
export type ZoomLayout = 'natural' | 'fit' | 'fill' | 'wrap'

interface Options {
  /** Scrolling container. */
  scrollerRef: RefObject<HTMLElement | null>
  /** Unzoomed wrapper; carries the transform during a pinch. */
  stageRef: RefObject<HTMLElement | null>
  /** Element sized with CSS zoom once a gesture ends; scroll extents follow its real size. */
  contentRef: RefObject<HTMLElement | null>
  layout: ZoomLayout
  /** Re-measure when this changes (content rendered, another sheet). */
  layoutKey: unknown
  /** Pages or slides to hold on to when the screen rotates; without it, wrapped text holds its first line. */
  blocks?: string
  /** Told the scale after every zoom, e.g. to redraw canvases sharply. */
  onScale?: (scale: number) => void
}

const SAME_SCALE = 0.005

/** Zoom for a renderer's own scroller, applied with CSS zoom, plus a stable position across rotations. */
export function usePinchZoom({ scrollerRef, stageRef, contentRef, layout, layoutKey, blocks, onScale }: Options) {
  const scaleRef = useRef(1)
  const limitsRef = useRef<ZoomLimits>({ min: 0.5, max: 4 })
  const fitRef = useRef(1)
  const onScaleRef = useRef(onScale)
  onScaleRef.current = onScale

  const apply = useCallback(
    (scale: number) => {
      scaleRef.current = scale
      contentRef.current?.style.setProperty('zoom', String(scale))
      onScaleRef.current?.(scale)
    },
    [contentRef],
  )

  /** Measures the content at 100% and updates the limits and the scale that fits the screen. */
  const measure = useCallback(() => {
    const scroller = scrollerRef.current
    const content = contentRef.current
    if (!scroller || !content) return
    const style = getComputedStyle(scroller)
    const viewport = scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    if (layout === 'fill') content.style.width = `${viewport}px`
    // Measuring at 100% briefly shrinks the content, which would clamp the scroll offset.
    const { scrollLeft, scrollTop } = scroller
    content.style.setProperty('zoom', '1')
    const natural = layout === 'natural' || layout === 'fit' ? content.scrollWidth : viewport
    content.style.setProperty('zoom', String(scaleRef.current))
    scroller.scrollTo(scrollLeft, scrollTop)
    const limits = zoomLimits({ viewport, natural })
    limitsRef.current = limits
    fitRef.current = Math.min(1, clampScale(limits.fit, limits))
  }, [scrollerRef, contentRef, layout])

  useEffect(() => {
    measure()
    apply(layout === 'fit' ? fitRef.current : 1)
  }, [measure, apply, layout, layoutKey])

  useEffect(() => {
    const scroller = scrollerRef.current
    const stage = stageRef.current
    if (!scroller || !stage) return
    const capture = (x: number, y: number): Anchor | null =>
      blocks ? blockAnchor(scroller, blocks, x, y) : layout === 'wrap' ? textAnchor(scroller, x, y) : null

    const detachPinch = attachPinchZoom({
      scroller,
      stage,
      getScale: () => scaleRef.current,
      getLimits: () => limitsRef.current,
      commit: (scale, move) => {
        const anchor = layout === 'wrap' ? capture(move.screenX, move.screenY) : null
        apply(scale)
        if (anchor) anchor.restore(move.screenX + move.panX, move.screenY + move.panY)
        else scrollToFocus(scroller, scale, move)
      },
    })
    const detachResize = keepPositionOnResize({
      scroller,
      capture,
      onWidthChange: (oldWidth, newWidth) => {
        const wasFitted = layout === 'fit' && Math.abs(scaleRef.current - fitRef.current) < SAME_SCALE
        measure()
        const kept = layout === 'fill' ? scaleAfterResize(scaleRef.current, oldWidth, newWidth) : scaleRef.current
        apply(wasFitted ? fitRef.current : clampScale(kept, limitsRef.current))
      },
    })
    return () => {
      detachPinch()
      detachResize()
    }
    // layoutKey: some renderers mount the scroller only once the document is parsed.
  }, [scrollerRef, stageRef, apply, measure, layout, blocks, layoutKey])
}
