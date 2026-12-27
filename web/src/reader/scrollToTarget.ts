const TIMEOUT_MS = 4000
const STABLE_FRAMES = 6
/** Room kept free for the floating zoom buttons and page number. */
const BOTTOM_CLEARANCE_PX = 90
const EDGE_PX = 12

/** Scroll offset change that brings [start, end] inside [viewStart, viewEnd]; 0 when it already is. */
export function shiftIntoView(start: number, end: number, viewStart: number, viewEnd: number): number {
  if (start >= viewStart && end <= viewEnd) return 0
  return start - (viewStart + (viewEnd - viewStart) * 0.3)
}

interface Target {
  /** Where the target is once it is drawn, or null while it isn't. */
  locate(): Range | Element | null
  /** Scrolls roughly to it, so the page draws it. */
  approach(): void
}

let cancelRunning: (() => void) | null = null

/** Brings something into view that may not be drawn yet; stops when it settles or the user takes over. */
export function scrollToTarget(scroller: HTMLElement, { locate, approach }: Target): void {
  cancelRunning?.()
  const until = performance.now() + TIMEOUT_MS
  let frame = 0
  let stable = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    scroller.removeEventListener('touchstart', stop)
    if (cancelRunning === stop) cancelRunning = null
  }
  const tick = () => {
    const rect = locate()?.getBoundingClientRect()
    if (!rect || (!rect.height && !rect.width)) {
      stable = 0
      approach()
    } else {
      const view = scroller.getBoundingClientRect()
      const dy = shiftIntoView(rect.top, rect.bottom, view.top + EDGE_PX, view.top + scroller.clientHeight - BOTTOM_CLEARANCE_PX)
      const dx = shiftIntoView(rect.left, Math.min(rect.right, rect.left + scroller.clientWidth / 2), view.left + EDGE_PX, view.left + scroller.clientWidth - EDGE_PX)
      const before = [scroller.scrollTop, scroller.scrollLeft]
      if (dy) scroller.scrollTop += dy
      if (dx) scroller.scrollLeft += dx
      stable = before[0] === scroller.scrollTop && before[1] === scroller.scrollLeft ? stable + 1 : 0
    }
    if (stable < STABLE_FRAMES && performance.now() < until) frame = requestAnimationFrame(tick)
    else stop()
  }
  scroller.addEventListener('touchstart', stop, { passive: true })
  cancelRunning = stop
  tick()
}
