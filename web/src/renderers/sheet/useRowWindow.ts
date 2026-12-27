import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { chunkAt, chunkOffsets, type RowChunk } from '../../sheet/rowWindow'

/** Rows are drawn this many screens beyond the visible ones, so a flick doesn't outrun them. */
const OVERSCAN_SCREENS = 1
const HEADER_PX = 24

/** Zoom of the element the table sits in (usePinchZoom sets it inline). */
const zoomOf = (table: HTMLElement) => Number(table.parentElement?.style.getPropertyValue('zoom')) || 1

/** Which rows to draw for the current scroll position, and the height of everything above and below them. */
/** Lets the owner ask where a row is, without re-rendering on every measurement. */
export interface RowLocator {
  offsetOf(row: number): number
}

export function useRowWindow(
  chunks: readonly RowChunk[],
  scrollerRef: RefObject<HTMLElement | null>,
  tableRef: RefObject<HTMLTableElement | null>,
  locatorRef?: RefObject<RowLocator | null>,
) {
  // Real heights of the chunks drawn so far; wrapped text makes some taller than expected.
  const [measured, setMeasured] = useState<ReadonlyMap<number, number>>(new Map())
  const offsets = useMemo(() => chunkOffsets(chunks, measured), [chunks, measured])
  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets
  const [range, setRange] = useState<readonly [number, number]>([0, 0])

  useImperativeHandle(
    locatorRef,
    () => ({
      offsetOf(row) {
        const index = chunks.findIndex((chunk) => row < chunk.end)
        if (index === -1 || !tableRef.current) return 0
        const { start, end } = chunks[index]
        const top = offsetsRef.current[index]
        const height = offsetsRef.current[index + 1] - top
        return (top + (height * (row - start)) / (end - start)) * zoomOf(tableRef.current)
      },
    }),
    [chunks, tableRef],
  )

  const update = useCallback(() => {
    const scroller = scrollerRef.current
    const table = tableRef.current
    if (!scroller || !table || offsetsRef.current.length < 2) return
    const zoom = zoomOf(table)
    const top = scroller.scrollTop / zoom - HEADER_PX
    const height = scroller.clientHeight / zoom
    const first = chunkAt(offsetsRef.current, top - height * OVERSCAN_SCREENS)
    const last = chunkAt(offsetsRef.current, top + height * (1 + OVERSCAN_SCREENS))
    setRange((now) => (now[0] === first && now[1] === last ? now : [first, last]))
  }, [scrollerRef, tableRef])

  useEffect(() => {
    const scroller = scrollerRef.current
    const table = tableRef.current
    if (!scroller || !table) return
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    // Fires when the screen rotates and, through the zoomed wrapper's size, after a zoom.
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    if (table.parentElement) observer.observe(table.parentElement)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [scrollerRef, tableRef, update])

  // Learn the real heights; when a chunk above the screen turns out taller, move along so the view stays put.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const table = tableRef.current
    if (!scroller || !table) return
    const next = new Map(measured)
    const zoom = zoomOf(table)
    const top = scroller.scrollTop / zoom - HEADER_PX
    let shift = 0
    for (const body of table.querySelectorAll<HTMLElement>('tbody[data-chunk]')) {
      const index = Number(body.dataset.chunk)
      const height = body.offsetHeight
      const known = measured.get(index) ?? chunks[index]?.height
      if (known === undefined || Math.abs(known - height) < 1) continue
      next.set(index, height)
      if (offsets[index] + known <= top) shift += height - known
    }
    if (next.size === measured.size && [...next].every(([i, h]) => measured.get(i) === h)) return
    setMeasured(next)
    if (shift) scroller.scrollTop += shift * zoom
  }, [scrollerRef, tableRef, chunks, measured, offsets, range])

  const first = Math.min(range[0], Math.max(0, chunks.length - 1))
  const last = Math.min(range[1], chunks.length - 1)
  return {
    first,
    last,
    before: offsets[first] ?? 0,
    after: chunks.length ? offsets[chunks.length] - offsets[last + 1] : 0,
  }
}
