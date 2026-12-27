import type ExcelJS from 'exceljs'
import * as XLSX from 'xlsx'

/** Rendering is DOM-based; beyond these limits a sheet is cut and flagged so the UI can say so. */
export const MAX_ROWS = 2000
export const MAX_COLS = 100
const DEFAULT_COL_WIDTH_CHARS = 8.43
const PX_PER_CHAR = 7
const COL_PADDING_PX = 5
const PX_PER_POINT = 96 / 72

export type Align = 'left' | 'center' | 'right'
export type VerticalAlign = 'top' | 'middle'

/** One drawn cell edge; no [color] means Excel's automatic/black line, which follows the theme's text colour. */
export interface CellEdge {
  width: number
  line: 'solid' | 'dashed' | 'dotted' | 'double'
  color?: string
}

export interface CellStyle {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  background?: string
  align?: Align
  wrap?: boolean
  /** Bottom is Excel's default and stays unset. */
  verticalAlign?: VerticalAlign
  fontSize?: number
}

export interface SheetCell {
  text: string
  style?: CellStyle
  colSpan?: number
  rowSpan?: number
  /** Covered by a merged range; not rendered. */
  hidden?: boolean
  numeric?: boolean
  /** Edges drawn by this cell; a neighbour's left/top border is moved to the cell before it (see assignEdges). */
  edgeRight?: CellEdge
  edgeBottom?: CellEdge
  /** Holds a formula; its shown value is the result Excel cached. */
  formula?: boolean
  /** Formatted as a date, so typed "18.10.2026" is stored as a date. */
  date?: boolean
}

export interface SheetModel {
  name: string
  rows: SheetCell[][]
  colWidths: number[]
  /** Row heights in px where the file sets one; rows still grow when wrapped text needs more. */
  rowHeights?: (number | undefined)[]
  /** Rows and columns the author hid in Excel (0-based); they keep their numbers and letters. */
  hiddenRows?: ReadonlySet<number>
  hiddenCols?: ReadonlySet<number>
  rowsTruncated: boolean
  colsTruncated: boolean
  hasFormulas?: boolean
}

// Default Office 2013+ theme: lt1, dk1, lt2, dk2, accent1..6, hyperlink, followed hyperlink.
const THEME_COLORS = [
  'FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '0563C1', '954F72',
]

function applyTint(hex: string, tint: number): string {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16)
    const v = tint < 0 ? c * (1 + tint) : c + (255 - c) * tint
    return Math.round(v).toString(16).padStart(2, '0').toUpperCase()
  }
  return channel(0) + channel(2) + channel(4)
}

export function resolveColor(color: Partial<ExcelJS.Color> | undefined): string | undefined {
  if (!color) return undefined
  // Some exporters write plain RRGGBB instead of AARRGGBB; Excel accepts both.
  if (color.argb && /^([0-9a-f]{2})?[0-9a-f]{6}$/i.test(color.argb)) return `#${color.argb.slice(-6).toUpperCase()}`
  if (color.theme !== undefined) {
    const base = THEME_COLORS[color.theme]
    if (!base) return undefined
    const tint = (color as { tint?: number }).tint ?? 0
    return `#${tint ? applyTint(base, tint) : base}`
  }
  return undefined
}

const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)
const MS_PER_DAY = 86_400_000

/** SSF formats with en-US separators; Turkish uses "." for thousands and "," for decimals. */
function toTurkishSeparators(text: string): string {
  return text.replace(/[.,]/g, (ch) => (ch === '.' ? ',' : '.'))
}

/**
 * Turkish workbooks commonly use "dd.mm.yyyy"; SSF reads a bare "." as a decimal point and throws.
 * Escape dots in date-only formats (no 0/# digit placeholders). A bare "/" is the locale's date
 * separator (Turkish Excel saves "dd/mm/yyyy"), shown as "." here.
 */
function normalizeFormat(numFmt: string | undefined): string {
  if (!numFmt) return 'General'
  const isDateLike = /[dmyhs]/i.test(numFmt) && !/[0#?]/.test(numFmt)
  return isDateLike ? numFmt.replace(/(?<!\\)[./]/g, '\\.') : numFmt
}

export function isDateFormat(numFmt: string | undefined): boolean {
  return !!numFmt && XLSX.SSF.is_date(normalizeFormat(numFmt))
}

/** A date format with a calendar part (day or year), not a time-only one like "hh:mm". */
export function isCalendarFormat(numFmt: string | undefined): boolean {
  return isDateFormat(numFmt) && /[dy]/i.test(numFmt!.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))
}

export function formatValue(value: unknown, numFmt: string | undefined): { text: string; numeric: boolean } {
  const format = normalizeFormat(numFmt)
  if (typeof value === 'number') {
    const formatted = safeFormat(format, value)
    return { text: XLSX.SSF.is_date(format) ? formatted : toTurkishSeparators(formatted), numeric: true }
  }
  if (value instanceof Date) {
    const serial = (value.getTime() - EXCEL_EPOCH_MS) / MS_PER_DAY
    return { text: safeFormat(numFmt ? format : 'dd\\.mm\\.yyyy', serial), numeric: true }
  }
  if (typeof value === 'boolean') return { text: value ? 'DOĞRU' : 'YANLIŞ', numeric: false }
  if (value === null || value === undefined) return { text: '', numeric: false }
  return { text: String(value), numeric: false }
}

function safeFormat(format: string, value: number): string {
  try {
    return XLSX.SSF.format(format, value)
  } catch {
    return String(value)
  }
}

function isFormula(value: ExcelJS.CellValue): boolean {
  return typeof value === 'object' && value !== null && ('formula' in value || 'sharedFormula' in value)
}

/** Unwraps ExcelJS composite values (formula, rich text, hyperlink, error) to a plain value. */
export function plainValue(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return value
  if (typeof value !== 'object' || value instanceof Date) return value
  if ('result' in value) return plainValue(value.result as ExcelJS.CellValue)
  if ('richText' in value) return value.richText.map((run) => run.text).join('')
  if ('hyperlink' in value) return value.text
  if ('error' in value) return value.error
  return ''
}

function styleOf(cell: ExcelJS.Cell): CellStyle | undefined {
  const { font, fill, alignment } = cell
  const style: CellStyle = {}
  if (font?.bold) style.bold = true
  if (font?.italic) style.italic = true
  if (font?.underline) style.underline = true
  if (font?.strike) style.strike = true
  if (font?.size) style.fontSize = font.size
  const color = resolveColor(font?.color)
  if (color && color !== '#000000') style.color = color
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const background = resolveColor(fill.fgColor)
    if (background) style.background = background
  }
  const horizontal = alignment?.horizontal
  if (horizontal === 'center' || horizontal === 'left' || horizontal === 'right') style.align = horizontal
  if (alignment?.wrapText) style.wrap = true
  if (alignment?.vertical === 'top') style.verticalAlign = 'top'
  // The type says "middle"; files (and ExcelJS at run time) say "center".
  if (['middle', 'center'].includes(alignment?.vertical as string)) style.verticalAlign = 'middle'
  return Object.keys(style).length ? style : undefined
}

const EDGE_LINES: Readonly<Record<string, Pick<CellEdge, 'width' | 'line'>>> = {
  medium: { width: 2, line: 'solid' },
  thick: { width: 3, line: 'solid' },
  double: { width: 3, line: 'double' },
  hair: { width: 1, line: 'dotted' },
  dotted: { width: 1, line: 'dotted' },
  dashed: { width: 1, line: 'dashed' },
  dashDot: { width: 1, line: 'dashed' },
  dashDotDot: { width: 1, line: 'dashed' },
  slantDashDot: { width: 2, line: 'dashed' },
  mediumDashed: { width: 2, line: 'dashed' },
  mediumDashDot: { width: 2, line: 'dashed' },
  mediumDashDotDot: { width: 2, line: 'dashed' },
}

function edgeOf(border: Partial<ExcelJS.Border> | undefined): CellEdge | undefined {
  if (!border?.style) return undefined
  const color = resolveColor(border.color)
  return { ...(EDGE_LINES[border.style] ?? { width: 1, line: 'solid' }), ...(color && color !== '#000000' ? { color } : {}) }
}

/**
 * Two neighbours share one line, but each may define it. Every cell draws only its right and bottom edge: its own,
 * or the left/top border of the cell after it. A merged cell takes these from the far side of its range.
 */
function assignEdges(rows: SheetCell[][], borderAt: (r: number, c: number) => Partial<ExcelJS.Borders> | undefined): SheetCell[][] {
  return rows.map((row, r) =>
    row.map((cell, c) => {
      if (cell.hidden) return cell
      const lastRow = r + (cell.rowSpan ?? 1) - 1
      const lastCol = c + (cell.colSpan ?? 1) - 1
      const edgeRight = edgeOf(borderAt(r, lastCol)?.right) ?? edgeOf(borderAt(r, lastCol + 1)?.left)
      const edgeBottom = edgeOf(borderAt(lastRow, c)?.bottom) ?? edgeOf(borderAt(lastRow + 1, c)?.top)
      return edgeRight || edgeBottom ? { ...cell, ...(edgeRight && { edgeRight }), ...(edgeBottom && { edgeBottom }) } : cell
    }),
  )
}

function applyMerges(rows: SheetCell[][], ranges: XLSX.Range[]): SheetCell[][] {
  const result = rows.map((row) => row.slice())
  for (const { s, e } of ranges) {
    if (s.r >= result.length || s.c >= (result[0]?.length ?? 0)) continue
    const lastRow = Math.min(e.r, result.length - 1)
    const lastCol = Math.min(e.c, result[0].length - 1)
    for (let r = s.r; r <= lastRow; r++) {
      for (let c = s.c; c <= lastCol; c++) {
        result[r][c] =
          r === s.r && c === s.c
            ? { ...result[r][c], rowSpan: lastRow - s.r + 1, colSpan: lastCol - s.c + 1 }
            : { ...result[r][c], hidden: true }
      }
    }
  }
  return result
}

const widthPx = (chars: number | undefined) =>
  Math.round((chars ?? DEFAULT_COL_WIDTH_CHARS) * PX_PER_CHAR + COL_PADDING_PX)

export function fromExcelJs(workbook: ExcelJS.Workbook): SheetModel[] {
  return workbook.worksheets
    .filter((ws) => ws.state === 'visible' || ws.state === undefined)
    .map((ws) => {
      const totalRows = ws.rowCount
      const rowCount = Math.min(totalRows, MAX_ROWS)
      const colCount = Math.min(ws.columnCount, MAX_COLS)
      const rows: SheetCell[][] = []
      let hasFormulas = false
      for (let r = 1; r <= rowCount; r++) {
        const row: SheetCell[] = []
        for (let c = 1; c <= colCount; c++) {
          const cell = ws.getCell(r, c)
          const { text, numeric } = formatValue(plainValue(cell.value), cell.numFmt)
          const model: SheetCell = { text, numeric, style: styleOf(cell) }
          if (isFormula(cell.value)) model.formula = hasFormulas = true
          if (isCalendarFormat(cell.numFmt)) model.date = true
          row.push(model)
        }
        rows.push(row)
      }
      const colWidths = Array.from({ length: colCount }, (_, i) => widthPx(ws.getColumn(i + 1).width))
      const merges = (ws.model.merges ?? []).map((ref) => XLSX.utils.decode_range(ref))
      const borderAt = (r: number, c: number) =>
        r < rowCount && c < colCount ? ws.getCell(r + 1, c + 1).border : undefined
      const rowHeights = Array.from({ length: rowCount }, (_, i) => {
        const height = ws.getRow(i + 1).height
        return height ? Math.round(height * PX_PER_POINT) : undefined
      })
      const indexesWhere = (length: number, test: (n: number) => boolean) =>
        new Set(Array.from({ length }, (_, i) => i).filter((i) => test(i + 1)))
      return {
        name: ws.name,
        rows: assignEdges(applyMerges(rows, merges), borderAt),
        colWidths,
        rowHeights,
        hiddenRows: indexesWhere(rowCount, (n) => !!ws.getRow(n).hidden),
        hiddenCols: indexesWhere(colCount, (n) => !!ws.getColumn(n).hidden),
        rowsTruncated: totalRows > MAX_ROWS,
        colsTruncated: ws.columnCount > MAX_COLS,
        hasFormulas,
      }
    })
}

export function fromSheetJs(workbook: XLSX.WorkBook): SheetModel[] {
  return workbook.SheetNames.map((name) => {
    const ws = workbook.Sheets[name]
    const ref = ws['!ref']
    if (!ref) return { name, rows: [], colWidths: [], rowsTruncated: false, colsTruncated: false }
    const range = XLSX.utils.decode_range(ref)
    const totalRows = range.e.r - range.s.r + 1
    const totalCols = range.e.c - range.s.c + 1
    const rowCount = Math.min(totalRows, MAX_ROWS)
    const colCount = Math.min(totalCols, MAX_COLS)
    const rows: SheetCell[][] = []
    for (let r = 0; r < rowCount; r++) {
      const row: SheetCell[] = []
      for (let c = 0; c < colCount; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c })] as XLSX.CellObject | undefined
        row.push({
          text: cell ? (cell.w ?? (cell.v === undefined ? '' : String(cell.v))) : '',
          numeric: cell?.t === 'n' || cell?.t === 'd',
        })
      }
      rows.push(row)
    }
    const colWidths = Array.from({ length: colCount }, (_, i) => widthPx(ws['!cols']?.[range.s.c + i]?.wch))
    const merges = (ws['!merges'] ?? []).map((m) => ({
      s: { r: m.s.r - range.s.r, c: m.s.c - range.s.c },
      e: { r: m.e.r - range.s.r, c: m.e.c - range.s.c },
    }))
    return {
      name,
      rows: applyMerges(rows, merges),
      colWidths,
      rowsTruncated: totalRows > MAX_ROWS,
      colsTruncated: totalCols > MAX_COLS,
    }
  })
}
