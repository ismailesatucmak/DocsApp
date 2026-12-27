import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from 'fflate'
import type { CellInput } from './editing'

/**
 * Saves cell edits by patching the original package: only the edited worksheets and workbook.xml change,
 * every other part (tables, charts, comments, pivots…) stays byte-identical. Re-serializing with ExcelJS
 * was rejected: it rewrites Excel tables into files Excel refuses to open and drops charts.
 */

export type SheetEdits = Map<string, CellInput>
/** Edits keyed by sheet name, then by A1 reference. */
export type WorkbookEdits = Map<string, SheetEdits>

export interface SheetInfo {
  part: string
  /** False when the sheet XML has cells without references, which we can't patch reliably. */
  editable: boolean
  /** Cells that must not change: table header cells (renaming them desyncs the table) and rich-data cells. */
  locked: Set<string>
}

const CELL_REF = /^([A-Z]+)(\d+)$/
const ROW = /<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g
const CELL = /<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? ''
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

function columnLetters(index: number): string {
  let label = ''
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + ((n - 1) % 26)) + label
  return label
}

function parseRef(ref: string): { col: number; row: number } {
  const match = CELL_REF.exec(ref)
  if (!match) throw new Error(`bad cell reference ${ref}`)
  return { col: columnIndex(match[1]), row: Number(match[2]) }
}

export function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
}

export function decodeXml(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    return ENTITIES[e] ?? m
  })
}

const escapeXml = (text: string) =>
  text.replace(INVALID_XML_CHARS, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function cellXml(ref: string, style: string | undefined, input: CellInput): string {
  const s = style ? ` s="${style}"` : ''
  switch (input.kind) {
    case 'empty':
      return `<c r="${ref}"${s}/>`
    case 'number':
      return `<c r="${ref}"${s}><v>${String(input.value)}</v></c>`
    case 'text':
      return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapeXml(input.value)}</t></is></c>`
  }
}

/** Style of a cell that does not exist yet: the row's (when custom formatted), else its column's. */
function defaultStyle(rowTag: string | undefined, cols: { min: number; max: number; style: string }[], col: number) {
  if (rowTag && attr(rowTag, 'customFormat') === '1') return attr(rowTag, 's')
  return cols.find((c) => col >= c.min && col <= c.max)?.style
}

function parseCols(xml: string) {
  const cols: { min: number; max: number; style: string }[] = []
  for (const [tag] of xml.matchAll(/<col\b[^>]*>/g)) {
    const style = attr(tag, 'style')
    if (style) cols.push({ min: Number(attr(tag, 'min')), max: Number(attr(tag, 'max')), style })
  }
  return cols
}

function patchRow(rowXml: string, edits: Map<number, [string, CellInput]>, cols: ReturnType<typeof parseCols>): string {
  const openEnd = rowXml.indexOf('>')
  const selfClosing = rowXml[openEnd - 1] === '/'
  // Drop `spans`: an optional hint that may no longer cover the row's cells.
  const rowTag = rowXml.slice(0, selfClosing ? openEnd - 1 : openEnd).replace(/\sspans="[^"]*"/, '').trimEnd()
  const body = selfClosing ? '' : rowXml.slice(openEnd + 1, rowXml.length - '</row>'.length)
  const pending = new Map(edits)

  const cells: { col: number; xml: string }[] = []
  for (const [cell] of body.matchAll(CELL)) {
    const ref = attr(cell.slice(0, cell.indexOf('>')), 'r')
    if (!ref) throw new Error('cell without reference')
    const col = parseRef(ref).col
    const edit = pending.get(col)
    if (edit) {
      // The UI locks formula cells; never replace one even if a lock was missed.
      if (/<f[\s>/]/.test(cell)) throw new Error(`cell ${ref} holds a formula`)
      pending.delete(col)
      cells.push({ col, xml: cellXml(ref, attr(cell.slice(0, cell.indexOf('>')), 's'), edit[1]) })
    } else {
      cells.push({ col, xml: cell })
    }
  }
  for (const [col, [ref, input]] of pending) {
    cells.push({ col, xml: cellXml(ref, defaultStyle(rowTag, cols, col), input) })
  }
  cells.sort((a, b) => a.col - b.col)
  // Anything in the row besides cells (e.g. extLst) is kept after them.
  const rest = body.replace(CELL, '')
  return `${rowTag}>${cells.map((c) => c.xml).join('')}${rest}</row>`
}

export function patchSheetXml(xml: string, edits: SheetEdits): string {
  if (edits.size === 0) return xml
  const byRow = new Map<number, Map<number, [string, CellInput]>>()
  for (const [ref, input] of edits) {
    const { row, col } = parseRef(ref)
    if (!byRow.has(row)) byRow.set(row, new Map())
    byRow.get(row)!.set(col, [ref, input])
  }
  const cols = parseCols(xml.slice(0, xml.search(/<sheetData\b/)))

  const empty = /<sheetData\s*\/>/.exec(xml)
  const start = empty ? empty.index : xml.indexOf('>', xml.search(/<sheetData\b/)) + 1
  const end = empty ? empty.index + empty[0].length : xml.indexOf('</sheetData>')
  if (start <= 0 || end < 0) throw new Error('no sheetData')
  const data = empty ? '' : xml.slice(start, end)

  const rows: { row: number; xml: string }[] = []
  for (const [rowXml] of data.matchAll(ROW)) {
    const r = attr(rowXml.slice(0, rowXml.indexOf('>')), 'r')
    if (!r) throw new Error('row without reference')
    const row = Number(r)
    const rowEdits = byRow.get(row)
    if (rowEdits) byRow.delete(row)
    rows.push({ row, xml: rowEdits ? patchRow(rowXml, rowEdits, cols) : rowXml })
  }
  for (const [row, rowEdits] of byRow) rows.push({ row, xml: patchRow(`<row r="${row}"/>`, rowEdits, cols) })
  rows.sort((a, b) => a.row - b.row)

  const sheetData = `<sheetData>${rows.map((r) => r.xml).join('')}</sheetData>`
  return empty ? xml.slice(0, start) + sheetData + xml.slice(end) : xml.slice(0, xml.lastIndexOf('<sheetData', start)) + sheetData + xml.slice(end + '</sheetData>'.length)
}

// Children of <workbook> that the schema places after <calcPr>.
const AFTER_CALC_PR = /<(?:oleSize|customWorkbookViews|pivotCaches|smartTagPr|smartTagTypes|webPublishing|fileRecoveryPr|webPublishObjects|extLst)\b|<\/workbook>/

/** Makes Excel recalculate on open: patched values leave cached formula results stale. */
export function enableFullCalc(xml: string): string {
  const calcPr = /<calcPr\b[^>]*?\/?>/.exec(xml)
  if (calcPr) {
    const tag = calcPr[0]
    const updated = /\sfullCalcOnLoad="/.test(tag)
      ? tag.replace(/\sfullCalcOnLoad="[^"]*"/, ' fullCalcOnLoad="1"')
      : tag.replace(/\s*(\/?)>$/, ' fullCalcOnLoad="1"$1>')
    return xml.slice(0, calcPr.index) + updated + xml.slice(calcPr.index + tag.length)
  }
  const at = AFTER_CALC_PR.exec(xml)
  if (!at) throw new Error('workbook.xml has no closing tag')
  return xml.slice(0, at.index) + '<calcPr fullCalcOnLoad="1"/>' + xml.slice(at.index)
}

function resolveTarget(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const parts = base.split('/').slice(0, -1)
  for (const segment of target.split('/')) {
    if (segment === '..') parts.pop()
    else if (segment !== '.') parts.push(segment)
  }
  return parts.join('/')
}

function relationships(files: Unzipped, part: string): Map<string, { type: string; target: string }> {
  const slash = part.lastIndexOf('/')
  const relsPath = `${part.slice(0, slash)}/_rels/${part.slice(slash + 1)}.rels`
  const result = new Map<string, { type: string; target: string }>()
  const rels = files[relsPath]
  if (!rels) return result
  for (const [tag] of strFromU8(rels).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(tag, 'Id')
    const target = attr(tag, 'Target')
    if (id && target && attr(tag, 'TargetMode') !== 'External') {
      result.set(id, { type: attr(tag, 'Type') ?? '', target: resolveTarget(part, decodeXml(target)) })
    }
  }
  return result
}

function rangeCells(range: string, onlyFirstRow: boolean): string[] {
  const [from, to = from] = range.replace(/\$/g, '').split(':')
  const a = parseRef(from)
  const b = parseRef(to)
  const cells: string[] = []
  for (let row = a.row; row <= (onlyFirstRow ? a.row : b.row); row++) {
    for (let col = a.col; col <= b.col; col++) cells.push(`${columnLetters(col)}${row}`)
  }
  return cells
}

function lockedCells(files: Unzipped, part: string, xml: string): Set<string> {
  const locked = new Set<string>()
  for (const { type, target } of relationships(files, part).values()) {
    if (!type.endsWith('/table') || !files[target]) continue
    const table = strFromU8(files[target])
    const tag = /<table\b[^>]*>/.exec(table)?.[0] ?? ''
    const ref = attr(tag, 'ref')
    if (ref && attr(tag, 'headerRowCount') !== '0') rangeCells(ref, true).forEach((c) => locked.add(c))
  }
  for (const [cell] of xml.matchAll(/<c\b[^>]*>/g)) {
    const ref = attr(cell, 'r')
    if (ref && (attr(cell, 'cm') || attr(cell, 'vm'))) locked.add(ref)
  }
  // Only the first cell of an array formula holds <f>; the rest of its range must not change either.
  for (const [formula] of xml.matchAll(/<f\b[^>]*>/g)) {
    const ref = attr(formula, 'ref')
    if (ref && attr(formula, 't') === 'array') rangeCells(ref, false).forEach((c) => locked.add(c))
  }
  return locked
}

/** We patch plain SpreadsheetML only; prefixed elements (<x:c>) would not match our patterns. */
const hasPrefixedElements = (xml: string, names: string) => new RegExp(`<\\w+:(?:${names})\\b`).test(xml)

const WORKBOOK = 'xl/workbook.xml'

/** Maps each worksheet name to its package part and the cells editing must leave alone. */
export function inspectWorkbook(bytes: Uint8Array): Map<string, SheetInfo> {
  const files = unzipSync(bytes)
  const rels = relationships(files, WORKBOOK)
  const sheets = new Map<string, SheetInfo>()
  const workbook = strFromU8(files[WORKBOOK])
  const workbookPatchable = !hasPrefixedElements(workbook, 'workbook|calcPr')
  for (const [tag] of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(tag, 'name')
    const id = attr(tag, 'r:id')
    const part = id ? rels.get(id)?.target : undefined
    if (!name || !part || !files[part]) continue
    const xml = strFromU8(files[part])
    const editable =
      workbookPatchable &&
      /<sheetData\b/.test(xml) &&
      !hasPrefixedElements(xml, 'sheetData|row|c') &&
      !/<c(?![^>]*\sr=")[\s>/]/.test(xml) &&
      !/<row(?![^>]*\sr=")[\s>/]/.test(xml)
    sheets.set(decodeXml(name), { part, editable, locked: lockedCells(files, part, xml) })
  }
  return sheets
}

/** Applies [edits] to the original .xlsx bytes, keeping the entry order and every untouched part. */
export function patchWorkbook(original: Uint8Array, edits: WorkbookEdits): Uint8Array {
  const files = unzipSync(original)
  const sheets = inspectWorkbook(original)
  const result: Unzipped = {}
  const patchedParts = new Map<string, SheetEdits>()
  for (const [name, sheetEdits] of edits) {
    const info = sheets.get(name)
    if (!info) throw new Error(`unknown sheet ${name}`)
    if (!info.editable) throw new Error(`sheet ${name} is not editable`)
    if (sheetEdits.size) patchedParts.set(info.part, sheetEdits)
  }
  for (const [name, data] of Object.entries(files)) {
    const sheetEdits = patchedParts.get(name)
    if (sheetEdits) result[name] = strToU8(patchSheetXml(strFromU8(data), sheetEdits))
    else if (name === WORKBOOK && patchedParts.size) result[name] = strToU8(enableFullCalc(strFromU8(data)))
    else result[name] = data
  }
  return zipSync(result)
}
