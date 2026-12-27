import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { rangeIn, textIn } from '../../reader/domText'
import { createFinder } from '../../reader/find'
import { createMatchPainter } from '../../reader/matchPainter'
import { registerReader } from '../../reader/readerApi'
import { scrollToTarget } from '../../reader/scrollToTarget'
import { useReadingPosition, type PositionKeeper } from '../../reader/useReadingPosition'
import type { SheetCell, SheetModel } from '../../sheet/sheetModel'
import { rowText, sheetRowOf, cellAt } from '../../sheet/rowText'

const HEADER_PX = 24
/**
 * Printing draws every row at once and Android's preview keeps all of it: 15,000 cells took half a gigabyte and
 * froze a 2 GB phone.
 */
const MAX_PRINT_CELLS = 7500
const MAX_PRINT_ROWS = 1500

export const printableRows = (columns: number) => Math.min(MAX_PRINT_ROWS, Math.max(50, Math.floor(MAX_PRINT_CELLS / Math.max(1, columns))))
/** Width of an A4 page inside the print margins, in CSS px. */
const PAPER_PX = { portrait: 703, landscape: 1032 }
const MIN_PRINT_ZOOM = 0.35

interface SheetReaderOptions {
  sheets: readonly SheetModel[]
  active: number
  edits: ReadonlyMap<string, ReadonlyMap<number, ReadonlyMap<number, SheetCell>>>
  scrollerRef: RefObject<HTMLDivElement | null>
  /** Shows the part of a sheet that holds [row]. */
  showRow: (sheet: number, row: number) => void
  /** Scroll offset of [row] in the shown part, estimated until the row is drawn. */
  offsetOf: (row: number) => number
}

/** The first row at the top of the screen. */
function topRow(scroller: HTMLElement): number {
  const top = scroller.getBoundingClientRect().top + HEADER_PX
  for (const row of scroller.querySelectorAll<HTMLElement>('tr[data-row]')) {
    if (row.getBoundingClientRect().bottom > top) return Number(row.dataset.row)
  }
  return 0
}

/** Search across all sheets, the reading position and printing of a workbook. */
export function useSheetReader(options: SheetReaderOptions) {
  const { sheets, scrollerRef } = options
  const optionsRef = useRef(options)
  optionsRef.current = options
  const [printing, setPrinting] = useState(false)
  // Row number of each sheet's first row in the list of all rows.
  const starts = useMemo(() => {
    let next = 0
    return sheets.map((sheet) => (next += sheet.rows.length) - sheet.rows.length)
  }, [sheets])

  const reveal = useCallback(
    (sheet: number, row: number, locate: () => Range | Element | null) => {
      const scroller = scrollerRef.current
      if (!scroller) return
      optionsRef.current.showRow(sheet, row)
      scrollToTarget(scroller, {
        locate,
        approach: () => {
          scroller.scrollTop = optionsRef.current.offsetOf(row)
        },
      })
    },
    [scrollerRef],
  )

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const painter = createMatchPainter(scroller, 'td[data-col]')
    const total = sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0)
    const rowOf = (unit: number) => {
      const at = sheetRowOf(starts, unit)
      const { edits } = optionsRef.current
      return { ...at, cells: sheets[at.sheet].rows.at(at.row) ?? [], edited: edits.get(sheets[at.sheet].name)?.get(at.row) }
    }
    const finder = createFinder({
      unitCount: () => total,
      currentUnit: () => starts[optionsRef.current.active] + topRow(scroller),
      textOf: (unit) => {
        const { cells, edited } = rowOf(unit)
        return rowText(cells, edited)
      },
      reveal(match, pattern) {
        const { sheet, row, cells, edited } = rowOf(match.unit)
        const { col, offset } = cellAt(cells, edited, match.start)
        const locate = () => {
          if (optionsRef.current.active !== sheet) return null
          const cell = scroller.querySelector(`tr[data-row="${row}"] td[data-col="${col}"]`)
          return cell && rangeIn(cell, offset, Math.min(offset + match.end - match.start, textIn(cell).length))
        }
        painter.show(pattern, locate)
        reveal(sheet, row, locate)
      },
      clear: painter.clear,
    })
    const unregister = registerReader({
      finder,
      print: {
        async prepare() {
          flushSync(() => setPrinting(true))
          const table = scroller.querySelector<HTMLElement>('.sheet__table')
          const width = table?.offsetWidth ?? 0
          const landscape = width > PAPER_PX.portrait
          const zoom = Math.max(MIN_PRINT_ZOOM, Math.min(1, (landscape ? PAPER_PX.landscape : PAPER_PX.portrait) / (width || 1)))
          document.documentElement.style.setProperty('--print-zoom', String(zoom))
          return { landscape }
        },
        finish: () => setPrinting(false),
      },
    })
    return () => {
      painter.clear()
      unregister()
    }
  }, [sheets, starts, scrollerRef, reveal])

  const keeper = useMemo<PositionKeeper>(
    () => ({
      capture(scroller) {
        const { active } = optionsRef.current
        if (scroller.scrollTop <= 1 && scroller.scrollLeft <= 1 && active === 0) return ''
        return `${active}:${topRow(scroller)}:${Math.round(scroller.scrollLeft)}`
      },
      restore(scroller, position) {
        const [sheet, row, left] = position.split(':').map(Number)
        if (!(row >= 0 && row < (sheets[sheet]?.rows.length ?? 0))) return
        optionsRef.current.showRow(sheet, row)
        const find = () => (optionsRef.current.active === sheet ? scroller.querySelector(`tr[data-row="${row}"]`) : null)
        let frames = 0
        const tick = () => {
          const drawn = find()
          if (drawn) {
            scroller.scrollTop += drawn.getBoundingClientRect().top - scroller.getBoundingClientRect().top - HEADER_PX
            scroller.scrollLeft = left || 0
          } else {
            scroller.scrollTop = optionsRef.current.offsetOf(row)
          }
          if (++frames < 30) requestAnimationFrame(tick)
          else scroller.removeEventListener('touchstart', stop)
        }
        const stop = () => (frames = Infinity)
        scroller.addEventListener('touchstart', stop, { passive: true, once: true })
        tick()
      },
    }),
    [sheets],
  )
  useReadingPosition(scrollerRef, true, keeper, () => {
    optionsRef.current.showRow(0, 0)
    scrollerRef.current?.scrollTo(0, 0)
  })
  return { printing }
}
