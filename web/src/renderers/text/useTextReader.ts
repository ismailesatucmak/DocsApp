import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { rangeIn } from '../../reader/domText'
import { createFinder } from '../../reader/find'
import { createMatchPainter } from '../../reader/matchPainter'
import { registerReader } from '../../reader/readerApi'
import { scrollToTarget } from '../../reader/scrollToTarget'
import { blockPosition, useReadingPosition, type PositionKeeper } from '../../reader/useReadingPosition'
import type { TextBlock } from '../../text/textBlocks'
import { partOf } from '../../zoom/parts'

/** About 100 pages; the print preview holds all of them in memory. */
const MAX_PRINT_CHARS = 300_000

const BLOCK = '.text__block'
const inPart = blockPosition(BLOCK)

/** The blocks that fit in one print job. */
export function printableBlocks(blocks: readonly TextBlock[]): readonly TextBlock[] {
  let chars = 0
  const end = blocks.findIndex((block) => (chars += block.text.length) > MAX_PRINT_CHARS)
  return end === -1 ? blocks : blocks.slice(0, Math.max(1, end))
}

interface TextReaderOptions {
  blocks: readonly TextBlock[]
  /** First block of each part. */
  starts: readonly number[]
  part: number
  setPart: (part: number) => void
  scrollerRef: RefObject<HTMLDivElement | null>
}

/** Search across all parts, the reading position and printing (of the shown part) of a text file. */
export function useTextReader(options: TextReaderOptions) {
  const { blocks, starts, scrollerRef } = options
  const optionsRef = useRef(options)
  const [printing, setPrinting] = useState(false)
  optionsRef.current = options
  const blockAt = useCallback((index: number) => scrollerRef.current?.querySelector(`[data-block="${index}"]`) ?? null, [scrollerRef])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const painter = createMatchPainter(scroller, BLOCK)
    const finder = createFinder({
      unitCount: () => blocks.length,
      currentUnit: () => {
        const top = scroller.getBoundingClientRect().top
        const first = [...scroller.querySelectorAll<HTMLElement>(BLOCK)].find((el) => el.getBoundingClientRect().bottom > top)
        return Number(first?.dataset.block ?? 0)
      },
      textOf: (index) => blocks[index].text,
      reveal(match, pattern) {
        const locate = () => {
          const block = blockAt(match.unit)
          return block && rangeIn(block, match.start, match.end)
        }
        painter.show(pattern, locate)
        optionsRef.current.setPart(partOf(starts, match.unit))
        scrollToTarget(scroller, {
          // A block away from the screen isn't laid out and has no text positions yet.
          locate: () => {
            const block = blockAt(match.unit)
            const rect = block?.getBoundingClientRect()
            const view = scroller.getBoundingClientRect()
            return rect && rect.bottom > view.top && rect.top < view.bottom ? locate() : null
          },
          approach: () => blockAt(match.unit)?.scrollIntoView({ block: 'nearest' }),
        })
      },
      clear: painter.clear,
    })
    const unregister = registerReader({
      finder,
      print: {
        async prepare() {
          flushSync(() => setPrinting(true))
          return { landscape: false }
        },
        finish: () => setPrinting(false),
      },
    })
    return () => {
      painter.clear()
      unregister()
    }
  }, [blocks, starts, scrollerRef, blockAt])

  // "part/block:fraction", with the block counted inside the part.
  const keeper = useMemo<PositionKeeper>(
    () => ({
      capture(scroller) {
        const { part } = optionsRef.current
        const place = inPart.capture(scroller)
        return place || part ? `${part}/${place || '0:0'}` : ''
      },
      restore(scroller, position) {
        const [part, place] = position.split('/')
        if (!(Number(part) < starts.length) || !place) return
        optionsRef.current.setPart(Number(part))
        requestAnimationFrame(() => inPart.restore(scroller, place))
      },
    }),
    [starts],
  )
  useReadingPosition(scrollerRef, true, keeper, () => {
    optionsRef.current.setPart(0)
    scrollerRef.current?.scrollTo(0, 0)
  })
  return { printing }
}
