import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { blockAnchor, holdAnchor, keepPositionOnResize } from '../../zoom/anchor'
import { attachPinchZoom } from '../../zoom/pinchGesture'
import { clampScale, scaleAfterResize } from '../../zoom/zoomMath'
import type { PageWidths } from './pageWidths'

export const PAGE_SELECTOR = '.docx-page'
export const SCROLLER_SELECTOR = '.docx-editor'
const STAGE_SELECTOR = '.docx-content-mount'
// Word's default when a document names no page size.
const DEFAULT_WIDTHS: PageWidths = { first: 816, widest: 816 }
/** Relative to the page fitted to the screen. */
const LIMITS = { min: 0.5, max: 4 }

/**
 * Zoom for the DOCX editor through its own `zoom` prop: CSS zoom around the editor would break caret placement.
 * At rest the widest page fits the screen (the editor itself only fits the first page, so a landscape section
 * after portrait pages would overflow); pinch and +/− multiply that fit, and rotation recomputes it.
 * [zoom] is null while the editor's own "fit page width" is enough.
 */
export function useDocxZoom(rootRef: RefObject<HTMLDivElement | null>, documentWidths: PageWidths | null) {
  const widths = documentWidths ?? DEFAULT_WIDTHS
  const [zoom, setZoom] = useState<number | null>(null)
  const [started, setStarted] = useState(false)
  const factorRef = useRef(1)
  // Width of the widest page at 100%, and the margin the editor keeps beside a fitted page.
  const layoutRef = useRef({ widest: 1, gutter: 0 })
  const mixed = widths.widest > widths.first + 1

  const applyFactor = useCallback(
    (factor: number) => {
      const root = rootRef.current
      if (!root) return
      factorRef.current = factor
      const { widest, gutter } = layoutRef.current
      const fit = (root.clientWidth - gutter) / widest
      flushSync(() => setZoom(factor === 1 && !mixed ? null : fit * factor))
    },
    [rootRef, mixed],
  )

  /** Call once the first page is painted; returns true when the zoom had to change to fit a wider page. */
  const start = useCallback(() => {
    const root = rootRef.current
    const page = root?.querySelector<HTMLElement>(PAGE_SELECTOR)
    if (!root || !page) return false
    layoutRef.current = { widest: widths.widest, gutter: root.clientWidth - page.getBoundingClientRect().width }
    setStarted(true)
    if (mixed) applyFactor(1)
    return mixed
  }, [rootRef, widths, mixed, applyFactor])

  useEffect(() => {
    const scroller = rootRef.current?.querySelector<HTMLElement>(SCROLLER_SELECTOR)
    const stage = rootRef.current?.querySelector<HTMLElement>(STAGE_SELECTOR)
    if (!started || !scroller || !stage) return
    const capture = (x: number, y: number) => blockAnchor(scroller, PAGE_SELECTOR, x, y)
    let release: (() => void) | undefined

    const detachPinch = attachPinchZoom({
      scroller,
      stage,
      getScale: () => factorRef.current,
      getLimits: () => LIMITS,
      commit: (factor, move) => {
        release?.()
        const anchor = capture(move.screenX, move.screenY)
        applyFactor(factor)
        // The editor lays pages out over the next frames.
        if (anchor) release = holdAnchor(scroller, anchor, move.screenX + move.panX, move.screenY + move.panY)
      },
    })
    const detachResize = keepPositionOnResize({
      scroller,
      capture,
      onWidthChange: (oldWidth, newWidth) =>
        applyFactor(clampScale(scaleAfterResize(factorRef.current, oldWidth, newWidth), LIMITS)),
    })
    return () => {
      release?.()
      detachPinch()
      detachResize()
    }
  }, [rootRef, started, applyFactor])

  return { zoom, start }
}
