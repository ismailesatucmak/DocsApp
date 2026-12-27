import { useCallback, useEffect, useMemo, type RefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { rangeIn } from '../../reader/domText'
import { createFinder } from '../../reader/find'
import { createMatchPainter } from '../../reader/matchPainter'
import { registerReader } from '../../reader/readerApi'
import { scrollToTarget } from '../../reader/scrollToTarget'
import { blockPosition, useReadingPosition } from '../../reader/useReadingPosition'
import { anchorToBlock, holdAnchor } from '../../zoom/anchor'
import { outlineOf, resolveDestination } from './pageLinks'

const PAGE = '.pdf__page'
const JUMP_GAP_PX = 12

async function pageText(pdf: PDFDocumentProxy, index: number): Promise<string> {
  try {
    const page = await pdf.getPage(index + 1)
    const { items } = await page.getTextContent()
    // Must equal the text of the page's text layer (reader/domText.ts), where a line end is a <br>.
    return items.map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : '')).join('')
  } catch (error) {
    console.error(`pdf search skipped page ${index + 1}`, error)
    return ''
  }
}

/** Search, table of contents, page jumps and the reading position of an open PDF. */
export function usePdfReader(pdf: PDFDocumentProxy | null, scrollerRef: RefObject<HTMLDivElement | null>, currentRef: RefObject<number>) {
  const goTo = useCallback(
    (page: number, fraction = 0) => {
      const scroller = scrollerRef.current
      if (!scroller) return
      const view = scroller.getBoundingClientRect()
      const anchor = anchorToBlock(scroller, PAGE, { index: page, fractionX: 0, fractionY: fraction, gap: JUMP_GAP_PX })
      holdAnchor(scroller, anchor, view.left + JUMP_GAP_PX, view.top)
    },
    [scrollerRef],
  )

  const openDestination = useCallback(
    (destination: unknown) => {
      if (!pdf) return
      resolveDestination(pdf, destination)
        .then((spot) => spot && goTo(spot.page, spot.fraction))
        .catch((error: unknown) => console.error('pdf link failed', error))
    },
    [pdf, goTo],
  )

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!pdf || !scroller) return
    const painter = createMatchPainter(scroller, '.textLayer')
    const finder = createFinder({
      unitCount: () => pdf.numPages,
      currentUnit: () => currentRef.current - 1,
      textOf: (page) => pageText(pdf, page),
      reveal(match, pattern) {
        const locate = () => {
          const layer = scroller.querySelector(`[data-text-page="${match.unit}"]`)
          return layer && rangeIn(layer, match.start, match.end)
        }
        painter.show(pattern, locate)
        const onPage = () => scroller.querySelector(`${PAGE}[data-page="${match.unit + 1}"]`)
        scrollToTarget(scroller, {
          locate,
          // Only while the page is away from the screen; nudging it every frame would restart its drawing.
          approach: () => {
            const rect = onPage()?.getBoundingClientRect()
            const view = scroller.getBoundingClientRect()
            if (rect && (rect.bottom < view.top || rect.top > view.bottom)) scroller.scrollTop += rect.top - view.top - JUMP_GAP_PX
          },
        })
      },
      clear: painter.clear,
    })
    const unregister = registerReader({ finder, pages: { count: pdf.numPages, goTo: (page) => goTo(page - 1) } })
    let removeOutline: (() => void) | undefined
    let closed = false
    outlineOf(pdf)
      .then((entries) => {
        if (closed || !entries.length) return
        removeOutline = registerReader({
          outline: entries.map(({ title, level, destination }) => ({ title, level, open: () => openDestination(destination) })),
        })
      })
      .catch((error: unknown) => console.error('pdf outline failed', error))
    return () => {
      closed = true
      painter.clear()
      unregister()
      removeOutline?.()
    }
  }, [pdf, scrollerRef, currentRef, goTo, openDestination])

  useReadingPosition(scrollerRef, pdf !== null, useMemo(() => blockPosition(PAGE), []))
  return { openDestination }
}
