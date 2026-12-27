import { useEffect, type RefObject } from 'react'
import type { PptxViewer } from '@aiden0z/pptx-renderer'
import { createListFinder } from '../../reader/find'
import { rangeIn, textIn } from '../../reader/domText'
import { createMatchPainter } from '../../reader/matchPainter'
import { registerReader } from '../../reader/readerApi'
import { scrollToTarget } from '../../reader/scrollToTarget'
import { searchPattern } from '../../reader/searchPattern'
import { blockPosition, useReadingPosition } from '../../reader/useReadingPosition'
import { anchorToBlock, holdAnchor } from '../../zoom/anchor'

const SLIDE = '[data-slide-index]'
const position = blockPosition(SLIDE)
const JUMP_GAP_PX = 12
/** More would exhaust the phone's memory in the print preview. */
const MAX_PRINT_SLIDES = 150

/** Position of hit number [nth] of [pattern] in the slide's text. */
function nthRange(slide: Element, pattern: RegExp, nth: number): Range | null {
  const hits = [...textIn(slide).matchAll(pattern)]
  const hit = hits[Math.min(nth, hits.length - 1)]
  return hit ? rangeIn(slide, hit.index, hit.index + hit[0].length) : null
}

/** Search, slide jumps, reading position and printing of a presentation. */
export function usePptxReader(viewer: PptxViewer | null, scrollerRef: RefObject<HTMLDivElement | null>) {
  useReadingPosition(scrollerRef, viewer !== null, position)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!viewer || !scroller) return
    const painter = createMatchPainter(scroller, SLIDE)
    const goTo = (index: number) =>
      holdAnchor(
        scroller,
        anchorToBlock(scroller, SLIDE, { index, fractionX: 0, fractionY: 0, gap: JUMP_GAP_PX }),
        JUMP_GAP_PX,
        scroller.getBoundingClientRect().top,
      )
    let pattern: RegExp | null = null

    const finder = createListFinder({
      search(query) {
        pattern = searchPattern(query)
        return pattern ? viewer.searchText(pattern) : []
      },
      reveal(hits, index) {
        const hit = hits[index]
        const matcher = pattern
        if (!matcher) return
        const nth = hits.slice(0, index).filter((other) => other.slideIndex === hit.slideIndex).length
        const slideOf = () => scroller.querySelectorAll(SLIDE)[hit.slideIndex]
        const locate = () => (slideOf() ? nthRange(slideOf(), matcher, nth) : null)
        painter.show(matcher, locate)
        scrollToTarget(scroller, { locate, approach: () => slideOf()?.scrollIntoView({ block: 'nearest' }) })
      },
      clear: painter.clear,
    })

    let printed: { root: HTMLElement; dispose: () => void } | null = null
    const finishPrint = () => {
      printed?.dispose()
      printed?.root.remove()
      printed = null
      document.documentElement.classList.remove('is-printing-slides')
    }
    const print = {
      // Only the slides near the screen are drawn, so printing gets its own complete set.
      async prepare() {
        finishPrint()
        if (viewer.slideCount > MAX_PRINT_SLIDES) throw new Error('too many slides to print')
        const root = document.createElement('div')
        root.className = 'pptx-print'
        document.body.append(root)
        const handles = Array.from({ length: viewer.slideCount }, (_, i) => {
          const page = document.createElement('div')
          page.className = 'pptx-print__slide'
          root.append(page)
          return viewer.renderSlideToContainer(i, page)
        })
        printed = { root, dispose: () => handles.forEach((handle) => handle?.dispose()) }
        document.documentElement.classList.add('is-printing-slides')
        document.documentElement.style.setProperty('--slide-print-zoom', String(PAPER_WIDTH_PX / viewer.slideWidth))
        await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => {})))
        return { landscape: viewer.slideWidth >= viewer.slideHeight }
      },
      finish: finishPrint,
    }
    const unregister = registerReader({ finder, print, pages: { count: viewer.slideCount, goTo: (slide) => void goTo(slide - 1) } })
    return () => {
      painter.clear()
      finishPrint()
      unregister()
    }
  }, [viewer, scrollerRef])
}

/** A4 landscape inside the print margins, in CSS px. */
const PAPER_WIDTH_PX = 1000
