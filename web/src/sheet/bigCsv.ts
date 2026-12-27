import { decodeBytes, detectEncoding } from '../text/decodeText'
import { lazyRows } from './rowList'
import { MAX_COLS, widthPx, type SheetModel } from './sheetModel'

const QUOTE = 0x22
const NEWLINE = 0x0a

/** Start offset of every record; line breaks inside quotes belong to the cell. The last entry is the file's end. */
export function indexRecords(
  bytes: Uint8Array,
  delimiter: number,
  { quotes = true }: { quotes?: boolean } = {},
): { starts: number[]; columns: number } {
  const starts: number[] = []
  let quoted = false
  let cellStart = 0
  let start = 0
  let columns = 0
  let cells = 1
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (quoted) {
      if (b !== QUOTE) continue
      if (bytes[i + 1] === QUOTE) i++
      else quoted = false
    }
    // Only a quote that opens the cell is quoting; `5" boru` is plain text.
    else if (b === QUOTE && quotes && i === cellStart) quoted = true
    else if (b === delimiter) {
      cells++
      cellStart = i + 1
    }
    else if (b === NEWLINE) {
      starts.push(start)
      if (cells > columns) columns = cells
      cells = 1
      start = cellStart = i + 1
    }
  }
  // A quote that is never closed would swallow the rest of the file.
  if (quoted) return indexRecords(bytes, delimiter, { quotes: false })
  if (start < bytes.length) {
    starts.push(start)
    if (cells > columns) columns = cells
  }
  starts.push(bytes.length)
  return { starts, columns }
}

/** Splits one record into its cells, undoing the quoting. */
export function splitRecord(record: string, delimiter: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < record.length; i++) {
    const ch = record[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (record[i + 1] === '"') cell += record[i++]
      else quoted = false
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) {
      cells.push(cell)
      cell = ''
    } else cell += ch
  }
  cells.push(cell)
  return cells
}

/** A CSV of any length: only record positions are kept, and rows are decoded as they scroll into view. */
export function readCsv(bytes: Uint8Array, delimiter: string, name = 'Sheet1'): SheetModel {
  const encoding = detectEncoding(bytes)
  // Record positions are found byte by byte, which needs one byte per separator.
  if (encoding.startsWith('utf-16')) return readCsv(new TextEncoder().encode(decodeBytes(bytes, encoding)), delimiter, name)
  const { starts, columns } = indexRecords(bytes, delimiter.charCodeAt(0))
  const colCount = Math.min(columns, MAX_COLS)
  const rows = lazyRows(starts.length - 1, (r) => {
    const cells = splitRecord(decodeBytes(bytes.subarray(starts[r], starts[r + 1]), encoding).replace(/\r?\n$/, ''), delimiter)
    return Array.from({ length: colCount }, (_, c) => ({ text: cells[c] ?? '' }))
  })
  return {
    name,
    rows,
    colWidths: Array.from({ length: colCount }, () => widthPx(undefined)),
    colsTruncated: columns > MAX_COLS,
  }
}
