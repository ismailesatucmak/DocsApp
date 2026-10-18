import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { clampScale, scrollAfterZoom, stepScale, zoomLimits, type ZoomLimits } from './zoomMath'

/** What the native +/− buttons call (see ViewerController); absent for renderers that use WebView zoom. */
export interface ZoomApi {
  step(direction: 1 | -1): void
}

declare global {
  interface Window {
    __docsappZoom?: ZoomApi
  }
}

interface Options {
  /** Scrolling container. */
  scrollerRef: RefObject<HTMLElement | null>
  /** Unzoomed wrapper; scaled with a transform while fingers move (cheap), so the layout isn't redone per frame. */
  stageRef: RefObject<HTMLElement | null>
  /** Element sized with CSS zoom once a gesture ends; scroll extents follow its real size. */
  contentRef: RefObject<HTMLElement | null>
  /** Start fitted to the screen width ("fit") or at 100% ("natural"). */
  initial: 'fit' | 'natural'
  /** Re-measure when this changes (content rendered, another sheet). */
  layoutKey: unknown
}

interface Gesture {
  distance: number
  scale: number
  focusX: number
  focusY: number
  scrollLeft: number
  scrollTop: number
  target: number
}

const distanceOf = (touches: TouchList) =>
  Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)

/**
 * Pinch and button zoom for content inside its own scroller. WebView's page zoom can't help here: the page is
 * as wide as the screen and only the inner scroller overflows, so the page can neither zoom out nor pan well.
 */
export function usePinchZoom({ scrollerRef, stageRef, contentRef, initial, layoutKey }: Options) {
  const scaleRef = useRef(1)
  const limitsRef = useRef<ZoomLimits>({ min: 0.5, max: 4 })

  const apply = useCallback(
    (scale: number) => {
      scaleRef.current = scale
      contentRef.current?.style.setProperty('zoom', String(scale))
    },
    [contentRef],
  )

  /** Applies [target] keeping the stage point (focusX, focusY) still on screen. */
  const commit = useCallback(
    (target: number, from: Pick<Gesture, 'scale' | 'focusX' | 'focusY' | 'scrollLeft' | 'scrollTop'>) => {
      const scroller = scrollerRef.current
      if (!scroller) return
      const ratio = target / from.scale
      apply(target)
      scroller.scrollLeft = scrollAfterZoom({ scroll: from.scrollLeft, focusInContent: from.focusX, ratio })
      scroller.scrollTop = scrollAfterZoom({ scroll: from.scrollTop, focusInContent: from.focusY, ratio })
    },
    [apply, scrollerRef],
  )

  // Measure the content at 100% and pick the limits and starting scale.
  useEffect(() => {
    const scroller = scrollerRef.current
    const content = contentRef.current
    if (!scroller || !content) return
    content.style.setProperty('zoom', '1')
    const style = getComputedStyle(scroller)
    const viewport = scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const limits = zoomLimits({ viewport, natural: content.scrollWidth })
    limitsRef.current = limits
    apply(initial === 'fit' ? Math.min(1, clampScale(limits.fit, limits)) : 1)
  }, [scrollerRef, contentRef, initial, layoutKey, apply])

  // Two-finger pinch. Listeners are non-passive so the WebView's own page zoom doesn't also react.
  useEffect(() => {
    const scroller = scrollerRef.current
    const stage = stageRef.current
    if (!scroller || !stage) return
    let gesture: Gesture | null = null

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return
      const rect = stage.getBoundingClientRect()
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2
      gesture = {
        distance: distanceOf(e.touches),
        scale: scaleRef.current,
        focusX: midX - rect.left,
        focusY: midY - rect.top,
        scrollLeft: scroller.scrollLeft,
        scrollTop: scroller.scrollTop,
        target: scaleRef.current,
      }
      stage.style.transformOrigin = `${gesture.focusX}px ${gesture.focusY}px`
      stage.style.willChange = 'transform'
    }
    const move = (e: TouchEvent) => {
      if (!gesture || e.touches.length !== 2) return
      e.preventDefault()
      gesture.target = clampScale((gesture.scale * distanceOf(e.touches)) / gesture.distance, limitsRef.current)
      stage.style.transform = `scale(${gesture.target / gesture.scale})`
    }
    const end = (e: TouchEvent) => {
      if (!gesture || e.touches.length >= 2) return
      const finished = gesture
      gesture = null
      stage.style.transform = ''
      stage.style.willChange = ''
      if (finished.target !== finished.scale) commit(finished.target, finished)
    }

    scroller.addEventListener('touchstart', start, { passive: true })
    scroller.addEventListener('touchmove', move, { passive: false })
    scroller.addEventListener('touchend', end)
    scroller.addEventListener('touchcancel', end)
    return () => {
      scroller.removeEventListener('touchstart', start)
      scroller.removeEventListener('touchmove', move)
      scroller.removeEventListener('touchend', end)
      scroller.removeEventListener('touchcancel', end)
    }
  }, [scrollerRef, stageRef, commit])

  // The native +/− buttons zoom around the centre of the visible area.
  useEffect(() => {
    const api: ZoomApi = {
      step: (direction) => {
        const scroller = scrollerRef.current
        const stage = stageRef.current
        if (!scroller || !stage) return
        const target = stepScale(scaleRef.current, direction, limitsRef.current)
        if (target === scaleRef.current) return
        const view = scroller.getBoundingClientRect()
        const rect = stage.getBoundingClientRect()
        commit(target, {
          scale: scaleRef.current,
          focusX: view.left + scroller.clientWidth / 2 - rect.left,
          focusY: view.top + scroller.clientHeight / 2 - rect.top,
          scrollLeft: scroller.scrollLeft,
          scrollTop: scroller.scrollTop,
        })
      },
    }
    window.__docsappZoom = api
    return () => {
      if (window.__docsappZoom === api) delete window.__docsappZoom
    }
  }, [scrollerRef, stageRef, commit])
}
