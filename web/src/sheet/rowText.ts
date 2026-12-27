import type { SheetCell } from './sheetModel'

type Edits = ReadonlyMap<number, SheetCell> | undefined

/** Keeps a search from matching across two cells. */
const CELL_BREAK = '\u0000'

const textOf = (cells: readonly SheetCell[], edited: Edits, col: number) =>
  cells[col].hidden ? '' : (edited?.get(col) ?? cells[col]).text

/** All cell texts of a row, for searching. */
export function rowText(cells: readonly SheetCell[], edited: Edits): string {
  let text = ''
  for (let col = 0; col < cells.length; col++) text += textOf(cells, edited, col) + CELL_BREAK
  return text
}

/** The cell holding position [start] of [rowText], and the offset inside that cell. */
export function cellAt(cells: readonly SheetCell[], edited: Edits, start: number): { col: number; offset: number } {
  let offset = start
  for (let col = 0; col < cells.length; col++) {
    const length = textOf(cells, edited, col).length
    if (offset <= length) return { col, offset }
    offset -= length + 1
  }
  return { col: 0, offset: 0 }
}

/** Finds the sheet and row of a row number counted across all sheets; [starts] holds each sheet's first number. */
export function sheetRowOf(starts: readonly number[], unit: number): { sheet: number; row: number } {
  let sheet = starts.length - 1
  while (sheet > 0 && starts[sheet] > unit) sheet--
  return { sheet, row: unit - starts[sheet] }
}
