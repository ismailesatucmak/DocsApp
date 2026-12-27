import { clampScale, scrollAfterZoom, stepScale, type ZoomLimits } from './zoomMath'

/** What the native +/− buttons call (see ViewerController.kt). Every renderer registers one. */
export interface ZoomApi {
  step(direction: 1 | -1): void
}

declare global {
  interface Window {
    __docsappZoom?: ZoomApi
  }
}

/** Where a zoom started and how the content should move; all positions in px. */
export interface ZoomMove {
  /** Scale before the zoom. */
  scale: number
  /** Fixed point: relative to the stage, and on screen. */
  focusX: number
  focusY: number
  screenX: number
  screenY: number
  scrollLeft: number
  scrollTop: number
  /** How far the fingers travelled together (two-finger pan). */
  panX: number
  panY: number
}

export interface PinchTarget {
  scroller: HTMLElement
  /** Scaled with a transform while the fingers move, so the layout isn't redone on every frame. */
  stage: HTMLElement
  getScale: () => number
  getLimits: () => ZoomLimits
  /** Lay the content out at [scale] and scroll so the focus stays under the fingers. */
  commit: (scale: number, move: ZoomMove) => void
}

/** Scrolls so the focus point stays put; for content whose size grows in proportion to the scale. */
export function scrollToFocus(scroller: HTMLElement, scale: number, move: ZoomMove): void {
  const ratio = scale / move.scale
  scroller.scrollLeft = scrollAfterZoom({ scroll: move.scrollLeft - move.panX, focusInContent: move.focusX, ratio })
  scroller.scrollTop = scrollAfterZoom({ scroll: move.scrollTop - move.panY, focusInContent: move.focusY, ratio })
}

const centreOf = (touches: TouchList) => ({
  x: (touches[0].clientX + touches[1].clientX) / 2,
  y: (touches[0].clientY + touches[1].clientY) / 2,
})
const distanceOf = (touches: TouchList) =>
  Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)

/**
 * Pinch, two-finger pan and button zoom for content inside its own scroller; one finger always scrolls natively.
 * The WebView's page zoom is off: it magnifies the whole page around a scroller that one finger can't move past.
 * Returns the cleanup function.
 */
export function attachPinchZoom({ scroller, stage, getScale, getLimits, commit }: PinchTarget): () => void {
  let gesture: (ZoomMove & { distance: number; target: number }) | null = null

  const moveFrom = (screenX: number, screenY: number): ZoomMove => {
    const rect = stage.getBoundingClientRect()
    return {
      scale: getScale(),
      focusX: screenX - rect.left,
      focusY: screenY - rect.top,
      screenX,
      screenY,
      scrollLeft: scroller.scrollLeft,
      scrollTop: scroller.scrollTop,
      panX: 0,
      panY: 0,
    }
  }

  const start = (e: TouchEvent) => {
    if (e.touches.length !== 2) return
    const centre = centreOf(e.touches)
    const from = moveFrom(centre.x, centre.y)
    gesture = { ...from, distance: Math.max(1, distanceOf(e.touches)), target: from.scale }
    stage.style.transformOrigin = `${from.focusX}px ${from.focusY}px`
    stage.style.willChange = 'transform'
  }
  const move = (e: TouchEvent) => {
    if (!gesture || e.touches.length !== 2) return
    if (e.cancelable) e.preventDefault()
    const centre = centreOf(e.touches)
    gesture = {
      ...gesture,
      target: clampScale((gesture.scale * distanceOf(e.touches)) / gesture.distance, getLimits()),
      panX: centre.x - gesture.screenX,
      panY: centre.y - gesture.screenY,
    }
    // A pinch that starts mid-scroll can't stop that scroll; cancel out what it moved so the content stays put.
    const shiftX = gesture.panX + scroller.scrollLeft - gesture.scrollLeft
    const shiftY = gesture.panY + scroller.scrollTop - gesture.scrollTop
    stage.style.transform = `translate(${shiftX}px, ${shiftY}px) scale(${gesture.target / gesture.scale})`
  }
  const end = (e: TouchEvent) => {
    if (!gesture || e.touches.length >= 2) return
    const { distance: _distance, target, ...finished } = gesture
    gesture = null
    stage.style.transform = ''
    stage.style.willChange = ''
    commit(target, finished)
  }

  const api: ZoomApi = {
    // The buttons zoom around the centre of the visible area.
    step: (direction) => {
      const target = stepScale(getScale(), direction, getLimits())
      if (target === getScale()) return
      const view = scroller.getBoundingClientRect()
      commit(target, moveFrom(view.left + scroller.clientWidth / 2, view.top + scroller.clientHeight / 2))
    },
  }

  scroller.addEventListener('touchstart', start, { passive: true })
  scroller.addEventListener('touchmove', move, { passive: false })
  scroller.addEventListener('touchend', end)
  scroller.addEventListener('touchcancel', end)
  window.__docsappZoom = api
  return () => {
    scroller.removeEventListener('touchstart', start)
    scroller.removeEventListener('touchmove', move)
    scroller.removeEventListener('touchend', end)
    scroller.removeEventListener('touchcancel', end)
    if (window.__docsappZoom === api) delete window.__docsappZoom
  }
}
