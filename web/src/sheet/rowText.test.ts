import { describe, expect, it } from 'vitest'
import { cellAt, rowText, sheetRowOf } from './rowText'
import type { SheetCell } from './sheetModel'

const cells = [{ text: 'ab' }, { text: 'merged', hidden: true }, { text: 'cd' }] as SheetCell[]

describe('rowText', () => {
  it('maps a position back to its cell', () => {
    const text = rowText(cells, undefined)
    expect(cellAt(cells, undefined, text.indexOf('cd') + 1)).toEqual({ col: 2, offset: 1 })
    expect(cellAt(cells, undefined, 0)).toEqual({ col: 0, offset: 0 })
  })

  it('searches the edited text of a cell', () => {
    expect(rowText(cells, new Map([[0, { text: 'yeni' } as SheetCell]]))).toContain('yeni')
  })

  it('finds the sheet of a row, skipping empty sheets', () => {
    expect(sheetRowOf([0, 3, 3], 2)).toEqual({ sheet: 0, row: 2 })
    expect(sheetRowOf([0, 3, 3], 4)).toEqual({ sheet: 2, row: 1 })
  })
})
