import type ExcelJS from 'exceljs'
import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from 'fflate'
import { normalizeStylesXml } from './normalizeStyles'
import { lazyRows, mergedRow, mergeIndex, rowSpansOf, type MergeRange } from './rowList'
import {
  MAX_COLS,
  PX_PER_POINT,
  edgeOf,
  formatValue,
  isDateFormat,
  styleOf,
  widthPx,
  type CellStyle,
  type SheetCell,
  type SheetModel,
} from './sheetModel'
import { attr, columnIndex, decodeXml } from './xlsxPatch'

/** ExcelJS builds several objects per cell; above this much sheet XML a phone runs out of memory. */
export const BIG_SHEET_XML_BYTES = 12_000_000

const LT = 0x3c
const GT = 0x3e
const SHEET_PART = /^xl\/worksheets\/[^/]+\.xml$/
const PROBE_COLS = 100
const DAYS_1904 = 1462

/** Reads only the zip directory. */
export function hasBigSheet(bytes: Uint8Array): boolean {
  let big = false
  unzipSync(bytes, {
    filter: (file) => {
      if (SHEET_PART.test(file.name) && file.originalSize > BIG_SHEET_XML_BYTES) big = true
      return false
    },
  })
  return big
}

/** Position of [text] in [bytes] at or after [from], or -1. */
function find(bytes: Uint8Array, text: string, from = 0): number {
  const needle = strToU8(text)
  for (let i = bytes.indexOf(needle[0], from); i !== -1; i = bytes.indexOf(needle[0], i + 1)) {
    let k = 1
    while (k < needle.length && bytes[i + k] === needle[k]) k++
    if (k === needle.length) return i
  }
  return -1
}

const tagAt = (bytes: Uint8Array, start: number) => strFromU8(bytes.subarray(start, bytes.indexOf(GT, start) + 1))

interface SheetXml {
  name: string
  part: string
  xml: Uint8Array
  /** Where the rows are: after `<sheetData>` and before its end tag. */
  dataStart: number
  dataEnd: number
}

function sheetParts(files: Unzipped): SheetXml[] {
  const workbook = strFromU8(files['xl/workbook.xml'])
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels'])
  const targets = new Map(
    [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [attr(tag, 'Id'), attr(tag, 'Target') ?? '']),
  )
  return [...workbook.matchAll(/<sheet\b[^>]*>/g)].flatMap(([tag]) => {
    if (/\sstate="(hidden|veryHidden)"/.test(tag)) return []
    const target = targets.get(/\s[\w]+:id="([^"]*)"/.exec(tag)?.[1]) ?? ''
    const part = target.startsWith('/') ? target.slice(1) : `xl/${target}`
    const xml = files[part]
    if (!xml || !SHEET_PART.test(part)) return []
    const open = find(xml, '<sheetData')
    if (open === -1) throw new Error(`no sheet data in ${part}`)
    const dataStart = xml.indexOf(GT, open) + 1
    const empty = xml[dataStart - 2] === 0x2f
    const dataEnd = empty ? dataStart : find(xml, '</sheetData>', dataStart)
    if (dataEnd === -1) throw new Error(`unclosed sheet data in ${part}`)
    return [{ name: decodeXml(attr(tag, 'name') ?? ''), part, xml, dataStart, dataEnd }]
  })
}

interface RowIndex {
  /** Start of `<row` for each 0-based row, or -1 when the file has no such row. */
  offsets: Int32Array
  heights: (number | undefined)[]
  hidden: Set<number>
  columns: number
}

function indexRows({ xml, dataStart, dataEnd }: SheetXml): RowIndex {
  let offsets = new Int32Array(1024).fill(-1)
  const heights: (number | undefined)[] = []
  const hidden = new Set<number>()
  let row = -1
  let lastRow = -1
  let columns = 0
  let cells = 0
  let lastCell = -1
  const closeRow = () => {
    if (lastCell === -1) return
    const ref = attr(tagAt(xml, lastCell), 'r')
    columns = Math.max(columns, cells, ref ? columnIndex(ref) : 0)
  }
  for (let i = xml.indexOf(LT, dataStart); i !== -1 && i < dataEnd; i = xml.indexOf(LT, i + 1)) {
    // `<c r=…>` or `<c>`; `<row …>`.
    if (xml[i + 1] === 0x63 && xml[i + 2] <= GT) {
      lastCell = i
      cells++
    } else if (xml[i + 1] === 0x72 && xml[i + 2] === 0x6f && xml[i + 3] === 0x77) {
      closeRow()
      cells = 0
      lastCell = -1
      const tag = tagAt(xml, i)
      row = Number(attr(tag, 'r') ?? row + 2) - 1
      if (row >= offsets.length) {
        const larger = new Int32Array(Math.max(row + 1, offsets.length * 2)).fill(-1)
        larger.set(offsets)
        offsets = larger
      }
      offsets[row] = i
      lastRow = Math.max(lastRow, row)
      const height = Number(attr(tag, 'ht'))
      if (height) heights[row] = Math.round(height * PX_PER_POINT)
      if (/\shidden="(1|true)"/.test(tag)) hidden.add(row)
    }
  }
  closeRow()
  return { offsets: offsets.slice(0, lastRow + 1), heights, hidden, columns }
}

/** Joins the text runs of a shared or inline string, leaving out phonetic hints. */
const textOf = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => decodeXml(m[1] ?? '')).join('')

/** Shared strings, decoded one at a time when a visible cell uses them. */
function sharedStrings(xml: Uint8Array | undefined): (index: number) => string {
  if (!xml) return () => ''
  const starts: number[] = []
  for (let i = xml.indexOf(LT); i !== -1; i = xml.indexOf(LT, i + 1)) {
    if (xml[i + 1] === 0x73 && xml[i + 2] === 0x69 && (xml[i + 3] === GT || xml[i + 3] === 0x20 || xml[i + 3] === 0x2f)) starts.push(i)
  }
  starts.push(xml.length)
  return (index) => (index >= 0 && index < starts.length - 1 ? textOf(strFromU8(xml.subarray(starts[index], starts[index + 1]))) : '')
}

interface CellFormat {
  style: CellStyle | undefined
  numFmt: string | undefined
  isDate: boolean
  border: Partial<ExcelJS.Borders> | undefined
}

/**
 * Lets ExcelJS read everything but the cells: column widths, merged ranges, and the cell formats through a probe
 * row that uses each of them once.
 */
async function readShell(files: Unzipped, sheets: SheetXml[]) {
  const { default: ExcelJS } = await import('exceljs')
  const styles = normalizeStylesXml(strFromU8(files['xl/styles.xml'] ?? strToU8('')))
  const cellXfs = /<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? ''
  const formatCount = Math.max(1, cellXfs.match(/<xf\b/g)?.length ?? 0)
  const shell: Unzipped = {}
  for (const [path, data] of Object.entries(files)) {
    if (/^(\[Content_Types\]\.xml|_rels\/|docProps\/|xl\/(workbook\.xml|_rels\/|theme\/))/.test(path)) shell[path] = data
  }
  if (styles) shell['xl/styles.xml'] = strToU8(styles)
  sheets.forEach(({ part, xml, dataStart, dataEnd }, index) => {
    const before = strFromU8(xml.subarray(0, dataStart)).replace(/\/>$/, '>')
    const merges = /<mergeCells\b[\s\S]*?<\/mergeCells>/.exec(strFromU8(xml.subarray(dataEnd)))?.[0] ?? ''
    shell[part] = strToU8(`${before}${index === 0 ? probeRows(formatCount) : ''}</sheetData>${merges}</worksheet>`)
  })
  const packed = zipSync(shell, { level: 0 })
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(packed.buffer as ArrayBuffer)
  const probe = workbook.getWorksheet(sheets[0].name)
  const formats = Array.from({ length: formatCount }, (_, i): CellFormat => {
    // Below any merged range, which would hide a cell's own style.
    const cell = probe!.getCell(PROBE_FIRST_ROW + Math.floor(i / PROBE_COLS), (i % PROBE_COLS) + 1)
    return { style: styleOf(cell), numFmt: cell.numFmt, isDate: isDateFormat(cell.numFmt), border: cell.border }
  })
  return { workbook, formats }
}

const PROBE_FIRST_ROW = 1_040_000

function probeRows(count: number): string {
  const rows: string[] = []
  for (let first = 0; first < count; first += PROBE_COLS) {
    const row = PROBE_FIRST_ROW + first / PROBE_COLS
    const cells = Array.from({ length: Math.min(PROBE_COLS, count - first) }, (_, c) => `<c s="${first + c}"><v>0</v></c>`)
    // References are required: ExcelJS places cells by them.
    rows.push(`<row r="${row}">${cells.map((cell, c) => cell.replace('<c', `<c r="${letters(c + 1)}${row}"`)).join('')}</row>`)
  }
  return rows.join('')
}

function letters(index: number): string {
  let label = ''
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + ((n - 1) % 26)) + label
  return label
}

const CELL = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g

interface RawCell {
  cell: SheetCell
  border: Partial<ExcelJS.Borders> | undefined
}

/**
 * Reads .xlsx files with hundreds of thousands of rows. The sheet stays as unzipped XML; an index of row positions
 * lets each row be parsed when it scrolls into view. Viewing only: editing needs the whole ExcelJS workbook.
 */
export async function readBigXlsx(bytes: Uint8Array): Promise<SheetModel[]> {
  const files = unzipSync(bytes, { filter: (file) => !/^xl\/(media|drawings|charts|embeddings)\//.test(file.name) })
  const sheets = sheetParts(files)
  if (sheets.length === 0) throw new Error('no sheets')
  const { workbook, formats } = await readShell(files, sheets)
  const shared = sharedStrings(files['xl/sharedStrings.xml'])
  const dateShift = workbook.properties.date1904 ? DAYS_1904 : 0

  const toCell = (attributes: string, body: string): RawCell => {
    const format = formats[Number(attr(attributes, 's') ?? 0)] ?? formats[0]
    const type = attr(attributes, 't')
    const raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1]
    const value = (): unknown => {
      if (type === 'inlineStr') return textOf(body)
      if (raw === undefined) return undefined
      if (type === 's') return shared(Number(raw))
      if (type === 'b') return raw === '1'
      if (type === 'str' || type === 'e') return decodeXml(raw)
      if (type === 'd') return new Date(raw)
      const number = Number(raw)
      return format.isDate ? number + dateShift : number
    }
    return { cell: { ...formatValue(value(), format.numFmt), style: format.style }, border: format.border }
  }

  return sheets.map((sheet) => {
    const index = indexRows(sheet)
    const ws = workbook.getWorksheet(sheet.name)
    const rowCount = index.offsets.length
    const colCount = Math.min(index.columns, MAX_COLS)
    const merges = (ws?.model.merges ?? []).map(parseRange)
    const mergesAt = mergeIndex(merges, rowCount)

    const rawRow = (r: number): (RawCell | undefined)[] => {
      const start = r < rowCount ? index.offsets[r] : -1
      if (start === -1) return []
      const end = rowEnd(sheet, start)
      const cells: (RawCell | undefined)[] = []
      let col = -1
      for (const match of strFromU8(sheet.xml.subarray(start, end)).matchAll(CELL)) {
        const ref = attr(match[1], 'r')
        col = ref ? columnIndex(ref) - 1 : col + 1
        if (col < colCount + 1) cells[col] = toCell(match[1], match[2] ?? '')
      }
      return cells
    }

    const rows = lazyRows(rowCount, (r) => {
      const own = rawRow(r)
      const ranges = mergesAt(r)
      // Neighbours share a line that either of them may define (see assignEdges).
      const borderRows = new Map<number, (RawCell | undefined)[]>([[r, own]])
      const borderAt = (row: number, c: number) => {
        if (!borderRows.has(row)) borderRows.set(row, rawRow(row))
        return borderRows.get(row)![c]?.border
      }
      const plain = Array.from({ length: colCount }, (_, c): SheetCell => own[c]?.cell ?? { text: '' })
      return mergedRow(plain, r, ranges, rowCount).map((cell, c) => {
        if (cell.hidden) return cell
        const lastRow = r + (cell.rowSpan ?? 1) - 1
        const lastCol = c + (cell.colSpan ?? 1) - 1
        const edgeRight = edgeOf(borderAt(r, lastCol)?.right) ?? edgeOf(borderAt(r, lastCol + 1)?.left)
        const edgeBottom = edgeOf(borderAt(lastRow, c)?.bottom) ?? edgeOf(borderAt(lastRow + 1, c)?.top)
        return edgeRight || edgeBottom ? { ...cell, ...(edgeRight && { edgeRight }), ...(edgeBottom && { edgeBottom }) } : cell
      })
    })
    return {
      name: sheet.name,
      rows,
      rowSpans: rowSpansOf(merges),
      colWidths: Array.from({ length: colCount }, (_, i) => widthPx(ws?.getColumn(i + 1).width)),
      rowHeights: index.heights,
      hiddenRows: index.hidden,
      hiddenCols: new Set(Array.from({ length: colCount }, (_, i) => i).filter((i) => ws?.getColumn(i + 1).hidden)),
      colsTruncated: index.columns > MAX_COLS,
    }
  })
}

/** The end of the row starting at [start]: the next row, or the end of the data. */
function rowEnd({ xml, dataEnd }: SheetXml, start: number): number {
  for (let i = xml.indexOf(LT, start + 1); i !== -1 && i < dataEnd; i = xml.indexOf(LT, i + 1)) {
    if (xml[i + 1] === 0x72 && xml[i + 2] === 0x6f && xml[i + 3] === 0x77) return i
  }
  return dataEnd
}

function parseRange(ref: string): MergeRange {
  const [first, last = first] = ref.split(':')
  const point = (cell: string) => ({ r: Number(/\d+$/.exec(cell)?.[0] ?? 1) - 1, c: columnIndex(cell) - 1 })
  return { s: point(first), e: point(last) }
}
