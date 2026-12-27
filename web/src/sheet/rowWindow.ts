/** A run of rows drawn or skipped as one unit; [end] is exclusive. */
export interface RowChunk {
  start: number
  end: number
  /** Expected height in px at 100%, exact unless wrapped text makes a row taller. */
  height: number
}

/** 3px padding twice, a 20px line and the 1px grid line (sheet.css). */
export const DEFAULT_ROW_PX = 27
const CELLS_PER_CHUNK = 1000
const MIN_CHUNK_ROWS = 10
const MAX_CHUNK_ROWS = 50

/** Splits a sheet into chunks, never through a merged cell: a table can't span one across two row groups. */
export function chunkRows(
  rowCount: number,
  colCount: number,
  rowSpans: readonly (readonly [number, number])[] = [],
  heightOf: (row: number) => number = () => DEFAULT_ROW_PX,
): RowChunk[] {
  const size = Math.min(MAX_CHUNK_ROWS, Math.max(MIN_CHUNK_ROWS, Math.floor(CELLS_PER_CHUNK / Math.max(1, colCount))))
  const spans = [...rowSpans].sort((a, b) => a[0] - b[0])
  const chunks: RowChunk[] = []
  let next = 0
  for (let start = 0; start < rowCount; ) {
    let end = Math.min(rowCount, start + size)
    while (next < spans.length && spans[next][0] < end) {
      end = Math.min(rowCount, Math.max(end, spans[next][1] + 1))
      next++
    }
    let height = 0
    for (let r = start; r < end; r++) height += heightOf(r)
    chunks.push({ start, end, height })
    start = end
  }
  return chunks
}

/** Top edge of every chunk plus the total height as the last entry. */
export function chunkOffsets(chunks: readonly RowChunk[], measured: ReadonlyMap<number, number>): Float64Array {
  const offsets = new Float64Array(chunks.length + 1)
  chunks.forEach((chunk, i) => (offsets[i + 1] = offsets[i] + (measured.get(i) ?? chunk.height)))
  return offsets
}

/** Index of the chunk at height [y]. */
export function chunkAt(offsets: Float64Array, y: number): number {
  let low = 0
  let high = Math.max(0, offsets.length - 2)
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (offsets[mid] <= y) low = mid
    else high = mid - 1
  }
  return low
}
