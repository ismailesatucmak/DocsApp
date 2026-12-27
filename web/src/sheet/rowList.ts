import type { SheetCell } from './sheetModel'

/** Rows of a sheet, read by index. A plain array fits; large sheets build each row only when it is shown. */
export interface RowList {
  readonly length: number
  at(index: number): SheetCell[] | undefined
}

const CACHED_ROWS = 2000

/** Rows made on demand by [build]. Recent rows are kept, so React sees the same row object while scrolling. */
export function lazyRows(length: number, build: (index: number) => SheetCell[]): RowList {
  const cache = new Map<number, SheetCell[]>()
  return {
    length,
    at(index) {
      if (index < 0 || index >= length) return undefined
      const known = cache.get(index)
      if (known) return known
      const row = build(index)
      if (cache.size >= CACHED_ROWS) cache.delete(cache.keys().next().value!)
      cache.set(index, row)
      return row
    },
  }
}

/** Zero-based inclusive cell range of a merged area. */
export interface MergeRange {
  s: { r: number; c: number }
  e: { r: number; c: number }
}

/** Applies the merged ranges touching row [r] to its cells: the first cell spans, the others are hidden. */
export function mergedRow(row: SheetCell[], r: number, ranges: readonly MergeRange[], rowCount: number): SheetCell[] {
  if (ranges.length === 0) return row
  const result = row.slice()
  for (const { s, e } of ranges) {
    if (s.c >= row.length) continue
    const lastRow = Math.min(e.r, rowCount - 1)
    const lastCol = Math.min(e.c, row.length - 1)
    for (let c = s.c; c <= lastCol; c++) {
      result[c] =
        r === s.r && c === s.c
          ? { ...result[c], rowSpan: lastRow - s.r + 1, colSpan: lastCol - s.c + 1 }
          : { ...result[c], hidden: true }
    }
  }
  return result
}

/** Looks up the merged ranges touching a row without walking the whole list for each one. */
export function mergeIndex(ranges: readonly MergeRange[], rowCount: number): (r: number) => readonly MergeRange[] {
  const byRow = new Map<number, MergeRange[]>()
  for (const range of ranges) {
    for (let r = range.s.r; r <= Math.min(range.e.r, rowCount - 1); r++) {
      const list = byRow.get(r)
      if (list) list.push(range)
      else byRow.set(r, [range])
    }
  }
  return (r) => byRow.get(r) ?? []
}

/** Row ranges that must be drawn together because a merged cell spans them; [first, last] inclusive. */
export const rowSpansOf = (ranges: readonly MergeRange[]): [number, number][] =>
  ranges.filter(({ s, e }) => e.r > s.r).map(({ s, e }) => [s.r, e.r])
