/** One cell of a row definition; positions are in twips (1/1440 inch). */
export interface RtfCell {
  right: number
  /** Continues the cell above or to the left. */
  mergedUp: boolean
  mergedLeft: boolean
  /** Index in the colour table; 0 is none. */
  shade: number
  borders: { top: boolean; right: boolean; bottom: boolean; left: boolean }
}

export interface RtfRow {
  left: number
  height: number
  cells: RtfCell[]
}

export interface MarkedRtf {
  bytes: Uint8Array
  rows: RtfRow[]
}

// Private-use characters: they pass through rtf.js as ordinary text and never occur in real documents.
export const ROW_START = '\ue000'
export const CELL_END = '\ue001'
export const ROW_END = '\ue002'

const ascii = (text: string) => Uint8Array.from(text, (ch) => ch.charCodeAt(0))
const OUTPUT = {
  rowStart: ascii('\\u-8192?'),
  cellEnd: ascii('\\u-8191?\\par '),
  rowEnd: ascii('\\u-8190?\\par '),
  nestedCellEnd: ascii('\\tab '),
  nestedRowEnd: ascii('\\par '),
}

const BACKSLASH = 0x5c
const OPEN = 0x7b
const CLOSE = 0x7d
const SPACE = 0x20
const MINUS = 0x2d
const isLetter = (b: number) => (b >= 97 && b <= 122) || (b >= 65 && b <= 90)
const isDigit = (b: number) => b >= 48 && b <= 57
const SIDES = { clbrdrt: 'top', clbrdrr: 'right', clbrdrb: 'bottom', clbrdrl: 'left' } as const
type Side = (typeof SIDES)[keyof typeof SIDES]

const emptyCell = (): Omit<RtfCell, 'right'> => ({
  mergedUp: false,
  mergedLeft: false,
  shade: 0,
  borders: { top: false, right: false, bottom: false, left: false },
})

/**
 * rtf.js knows no tables: it runs the text of all cells together. This ends every cell and row with a marked
 * paragraph instead, and returns the row definitions, so [buildTables] can put the table together afterwards.
 */
export function markTables(input: Uint8Array): MarkedRtf {
  const rows: RtfRow[] = []
  const parts: Uint8Array[] = []
  let kept = 0
  const replace = (from: number, to: number, by: Uint8Array) => {
    parts.push(input.subarray(kept, from), by)
    kept = to
  }

  let row: RtfRow = { left: 0, height: 0, cells: [] }
  let cell = emptyCell()
  let side: Side | null = null
  let started = false
  let depth = 0
  // Depth of the `{\*…}` group being passed over; nested tables keep their row definitions in one.
  let ignored = 0
  let nestedRow = false

  for (let i = 0; i < input.length; ) {
    const byte = input[i]
    if (byte === OPEN) {
      depth++
      if (!ignored && input[i + 1] === BACKSLASH && input[i + 2] === 0x2a) ignored = depth
      i++
      continue
    }
    if (byte === CLOSE) {
      i++
      if (ignored === depth) {
        ignored = 0
        if (nestedRow) replace(i, i, OUTPUT.nestedRowEnd)
        nestedRow = false
      }
      depth--
      continue
    }
    if (byte !== BACKSLASH) {
      i++
      continue
    }
    const start = i
    if (!isLetter(input[++i])) {
      i++
      continue
    }
    while (isLetter(input[i])) i++
    const word = String.fromCharCode(...input.subarray(start + 1, i))
    const numberAt = i
    if (input[i] === MINUS) i++
    while (isDigit(input[i])) i++
    const value = i > numberAt ? Number(String.fromCharCode(...input.subarray(numberAt, i))) : 0
    if (input[i] === SPACE) i++
    if (word === 'bin') i += Math.max(0, value)
    if (ignored) {
      if (word === 'nestrow') nestedRow = true
      continue
    }
    if (word in SIDES) {
      side = SIDES[word as keyof typeof SIDES]
      continue
    }
    switch (word) {
      case 'trowd':
        row = { left: 0, height: 0, cells: [] }
        cell = emptyCell()
        side = null
        if (!started) replace(start, i, OUTPUT.rowStart)
        started = true
        break
      case 'trleft':
        row.left = value
        break
      case 'trrh':
        row.height = Math.abs(value)
        break
      case 'clvmrg':
        cell.mergedUp = true
        break
      case 'clmrg':
        cell.mergedLeft = true
        break
      case 'clcbpat':
        cell.shade = value
        break
      case 'brdrs':
      case 'brdrth':
      case 'brdrdb':
      case 'brdrdot':
      case 'brdrdash':
      case 'brdrhair':
        if (side) cell.borders = { ...cell.borders, [side]: true }
        side = null
        break
      case 'cellx':
        row.cells.push({ ...cell, right: value })
        cell = emptyCell()
        side = null
        break
      case 'cell':
        replace(start, i, OUTPUT.cellEnd)
        started = true
        break
      case 'nestcell':
        replace(start, i, OUTPUT.nestedCellEnd)
        break
      case 'row':
        // Rows may share one definition, so it is copied.
        rows.push({ ...row, cells: [...row.cells] })
        replace(start, i, OUTPUT.rowEnd)
        started = false
        break
    }
  }
  if (!parts.length) return { bytes: input, rows }
  parts.push(input.subarray(kept))
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let at = 0
  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }
  return { bytes, rows }
}

const COLOR_TABLE_SEARCH_BYTES = 2_000_000

/** The document's colour table as CSS colours; entry 0 is "automatic" and empty. */
export function colorTable(input: Uint8Array): string[] {
  const head = new TextDecoder('latin1').decode(input.subarray(0, COLOR_TABLE_SEARCH_BYTES))
  const table = /\{\\colortbl([^}]*)\}/.exec(head)?.[1]
  if (!table) return []
  return table.split(';').map((entry) => {
    const part = (name: string) => new RegExp(`\\\\${name}(\\d+)`).exec(entry)?.[1]
    const [red, green, blue] = [part('red'), part('green'), part('blue')]
    return red && green && blue ? `rgb(${red}, ${green}, ${blue})` : ''
  })
}
