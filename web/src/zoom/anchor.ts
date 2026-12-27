/** Remembers a spot in the document; [restore] scrolls it back to screen position (x, y) after a new layout. */
export interface Anchor {
  restore(x: number, y: number): void
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/** Index of the block at height [y], or the next one below when [y] falls in a gap; the last one past the end. */
export function blockIndexAt(rects: readonly Pick<DOMRect, 'bottom'>[], y: number): number {
  const index = rects.findIndex((rect) => rect.bottom > y)
  return index === -1 ? rects.length - 1 : index
}

/**
 * Anchors to a page, slide or sheet matching [selector]: which one is at (x, y) and how far into it.
 * Keyed by position in the document because some engines rebuild the elements when the width changes.
 */
export function blockAnchor(scroller: HTMLElement, selector: string, x: number, y: number): Anchor | null {
  const rects = [...scroller.querySelectorAll(selector)].map((el) => el.getBoundingClientRect())
  if (rects.length === 0) return null
  const index = blockIndexAt(rects, y)
  const rect = rects[index]
  if (!rect.width || !rect.height) return null
  return anchorToBlock(scroller, selector, {
    index,
    fractionX: clamp01((x - rect.left) / rect.width),
    fractionY: clamp01((y - rect.top) / rect.height),
    // Above the block (in the gap before it): keep that distance, it doesn't grow with the page.
    gap: Math.max(0, rect.top - y),
  })
}

interface BlockSpot {
  index: number
  fractionX: number
  fractionY: number
  gap: number
}

/** Anchors to a known spot inside the block number [spot.index]. */
export function anchorToBlock(scroller: HTMLElement, selector: string, { index, fractionX, fractionY, gap }: BlockSpot): Anchor {
  return {
    restore(toX, toY) {
      const now = scroller.querySelectorAll(selector)[index]?.getBoundingClientRect()
      if (!now?.height) return
      scroller.scrollTop += now.top + fractionY * now.height - gap - toY
      scroller.scrollLeft += now.left + fractionX * now.width - toX
    },
  }
}

/** Anchors to the character at (x, y), for text that wraps differently at another width or size. */
export function textAnchor(scroller: HTMLElement, x: number, y: number): Anchor | null {
  const caret = document.caretRangeFromPoint?.(x, y)
  if (!caret || caret.startContainer.nodeType !== Node.TEXT_NODE || !scroller.contains(caret.startContainer)) return null
  const node = caret.startContainer as Text
  const start = Math.max(0, Math.min(caret.startOffset, node.length - 1))
  const lineTop = () => {
    const range = document.createRange()
    range.setStart(node, start)
    range.setEnd(node, Math.min(node.length, start + 1))
    return range.getBoundingClientRect().top
  }
  const offset = lineTop() - y
  return {
    restore(_x, toY) {
      scroller.scrollTop += lineTop() - offset - toY
    },
  }
}

// Engines re-lay out the document over a few frames after a resize (PDF pages, slides, DOCX).
const SETTLE_MS = 900

/** Re-applies [anchor] on every frame until the layout settles or the user touches the screen. */
export function holdAnchor(scroller: HTMLElement, anchor: Anchor, x: number, y: number, onDone?: () => void): () => void {
  const until = performance.now() + SETTLE_MS
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    scroller.removeEventListener('touchstart', stop)
    onDone?.()
  }
  const tick = () => {
    anchor.restore(x, y)
    if (performance.now() < until) frame = requestAnimationFrame(tick)
    else stop()
  }
  scroller.addEventListener('touchstart', stop, { passive: true })
  tick()
  return stop
}

interface KeepPositionOptions {
  scroller: HTMLElement
  capture: (x: number, y: number) => Anchor | null
  /** Runs before the position is restored, e.g. to fit the page to the new width. */
  onWidthChange?: (oldWidth: number, newWidth: number) => void
}

/**
 * Keeps the reading position when the screen rotates. The spot at the top of the screen is recorded while
 * scrolling, not on resize: by then the browser has already moved or clamped the scroll offset.
 */
export function keepPositionOnResize({ scroller, capture, onWidthChange }: KeepPositionOptions): () => void {
  let width = scroller.clientWidth
  let anchor: Anchor | null = null
  let frame = 0
  let release: (() => void) | null = null
  const readingPoint = () => {
    const rect = scroller.getBoundingClientRect()
    return [rect.left + scroller.clientWidth / 2, rect.top] as const
  }

  const record = () => {
    frame = 0
    if (release || scroller.clientWidth !== width) return
    anchor = scroller.scrollTop <= 1 ? null : capture(...readingPoint())
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(record)
  }
  const observer = new ResizeObserver(() => {
    if (scroller.clientWidth === width || scroller.clientWidth === 0) return
    const oldWidth = width
    width = scroller.clientWidth
    onWidthChange?.(oldWidth, width)
    release?.()
    if (!anchor) return
    release = holdAnchor(scroller, anchor, ...readingPoint(), () => {
      release = null
      schedule()
    })
  })

  scroller.addEventListener('scroll', schedule, { passive: true })
  observer.observe(scroller)
  return () => {
    release?.()
    cancelAnimationFrame(frame)
    scroller.removeEventListener('scroll', schedule)
    observer.disconnect()
  }
}
