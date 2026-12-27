import { rangeIn, textIn } from './domText'

const MATCH = 'find-match'
const ACTIVE = 'find-active'
const MAX_PAINTED = 2000
const REPAINT_MS = 80

export interface MatchPainter {
  /** Marks every hit of [pattern] near the screen, and [active] on top. */
  show(pattern: RegExp, active: () => Range | null): void
  clear(): void
}

/**
 * Colours search hits in the drawn part of a document. The CSS highlight API leaves the DOM alone, so it works on
 * rows, blocks and pages that React or pdf.js owns; hits are found again whenever those change.
 */
export function createMatchPainter(scroller: HTMLElement, selector: string): MatchPainter {
  const supported = typeof Highlight !== 'undefined' && 'highlights' in CSS
  let current: { pattern: RegExp; active: () => Range | null } | null = null
  let timer = 0

  const paint = () => {
    timer = 0
    if (!current || !supported) return
    const view = scroller.getBoundingClientRect()
    const margin = view.height / 2
    const all = new Highlight()
    for (const element of scroller.querySelectorAll(selector)) {
      const rect = element.getBoundingClientRect()
      if (rect.bottom < view.top - margin || rect.top > view.bottom + margin) continue
      for (const hit of textIn(element).matchAll(current.pattern)) {
        const range = rangeIn(element, hit.index, hit.index + hit[0].length)
        if (range) all.add(range)
        if (all.size >= MAX_PAINTED) break
      }
    }
    CSS.highlights.set(MATCH, all)
    const active = current.active()
    const top = active ? new Highlight(active) : new Highlight()
    top.priority = 1
    CSS.highlights.set(ACTIVE, top)
  }
  const schedule = () => {
    if (!timer) timer = window.setTimeout(paint, REPAINT_MS)
  }
  const observer = new MutationObserver(schedule)
  const stop = () => {
    observer.disconnect()
    scroller.removeEventListener('scroll', schedule)
    window.clearTimeout(timer)
    timer = 0
  }

  return {
    show(pattern, active) {
      if (!current) {
        observer.observe(scroller, { childList: true, subtree: true })
        scroller.addEventListener('scroll', schedule, { passive: true })
      }
      current = { pattern, active }
      schedule()
    },
    clear() {
      stop()
      current = null
      if (!supported) return
      CSS.highlights.delete(MATCH)
      CSS.highlights.delete(ACTIVE)
    },
  }
}
