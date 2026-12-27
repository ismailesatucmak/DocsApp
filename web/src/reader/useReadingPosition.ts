import { useEffect, useRef, type RefObject } from 'react'
import { postEvent } from '../editing/bridge'
import { anchorToBlock, blockIndexAt, holdAnchor } from '../zoom/anchor'
import { onGoToStart } from './readerApi'

const SAVE_AFTER_MS = 400

/** The place where this document was left, saved by the host. */
export const savedPosition = (): string => new URLSearchParams(window.location.search).get('pos') ?? ''

export interface PositionKeeper {
  /** Describes the place at the top of the screen; empty at the very beginning. */
  capture(scroller: HTMLElement): string
  restore(scroller: HTMLElement, position: string): void
}

/** Remembers which page, slide or block is at the top of the screen, and how far into it. */
export function blockPosition(selector: string): PositionKeeper {
  return {
    capture(scroller) {
      if (scroller.scrollTop <= 1) return ''
      const top = scroller.getBoundingClientRect().top
      const rects = [...scroller.querySelectorAll(selector)].map((el) => el.getBoundingClientRect())
      if (!rects.length) return ''
      const index = blockIndexAt(rects, top)
      const fraction = Math.min(1, Math.max(0, (top - rects[index].top) / (rects[index].height || 1)))
      return `${index}:${fraction.toFixed(4)}`
    },
    restore(scroller, position) {
      const [index, fraction] = position.split(':').map(Number)
      if (!Number.isInteger(index) || !Number.isFinite(fraction)) return
      const view = scroller.getBoundingClientRect()
      const anchor = anchorToBlock(scroller, selector, { index, fractionX: 0.5, fractionY: fraction, gap: 0 })
      holdAnchor(scroller, anchor, view.left + scroller.clientWidth / 2, view.top)
    },
  }
}

/**
 * Continues where the document was left and keeps telling the host the current place.
 * [ready] is the scroller's readiness; [keeper] may change between renders.
 */
export function useReadingPosition(scrollerRef: RefObject<HTMLElement | null>, ready: boolean, keeper: PositionKeeper, goToStart?: () => void) {
  const keeperRef = useRef(keeper)
  keeperRef.current = keeper
  const startRef = useRef(goToStart)
  startRef.current = goToStart

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!ready || !scroller) return
    const saved = savedPosition()
    if (saved) {
      keeperRef.current.restore(scroller, saved)
      onGoToStart(() => (startRef.current ? startRef.current() : scroller.scrollTo(0, 0)))
      postEvent({ type: 'resumed' })
    }
    let timer = 0
    let last = saved
    const save = () => {
      timer = 0
      const now = keeperRef.current.capture(scroller)
      if (now === last) return
      last = now
      postEvent({ type: 'position', value: now })
    }
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(save, SAVE_AFTER_MS)
    }
    scroller.addEventListener('scroll', schedule, { passive: true })
    return () => {
      window.clearTimeout(timer)
      scroller.removeEventListener('scroll', schedule)
      onGoToStart(null)
    }
  }, [scrollerRef, ready])
}
