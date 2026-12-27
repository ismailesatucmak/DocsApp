import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { hasBigSheet, readBigXlsx } from './bigXlsx'
import { fromExcelJs, type SheetModel } from './sheetModel'

async function sampleWorkbook(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Satış & Gider')
  ws.getCell('A1').value = 'Başlık <b>'
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF2563EB' } }
  ws.mergeCells('A1:C2')
  ws.getCell('A3').value = 1234.5
  ws.getCell('A3').numFmt = '#,##0.00'
  ws.getCell('B3').value = new Date(Date.UTC(2026, 9, 17))
  ws.getCell('B3').numFmt = 'dd.mm.yyyy'
  ws.getCell('C3').value = true
  ws.getCell('D3').value = { richText: [{ text: 'zengin ' }, { text: 'metin', font: { bold: true } }] }
  ws.getCell('A4').value = { formula: 'A3*2', result: 2469 }
  ws.getCell('B4').border = { left: { style: 'thick' }, bottom: { style: 'thin', color: { argb: 'FFFF0000' } } }
  ws.getCell('E9').value = 'boş satırlardan sonra'
  ws.getCell('E9').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }
  ws.getRow(9).height = 40
  ws.getRow(4).hidden = true
  ws.getColumn(2).width = 30
  ws.getColumn(3).hidden = true
  wb.addWorksheet('Gizli').state = 'hidden'
  wb.addWorksheet('İkinci').getCell('B2').value = 'ikinci sayfa'
  return new Uint8Array(await wb.xlsx.writeBuffer())
}

const allRows = (sheet: SheetModel) => Array.from({ length: sheet.rows.length }, (_, r) => sheet.rows.at(r)!)
/** What the reader shows; formula and date flags matter only for editing, which large files don't offer. */
const shown = (sheet: SheetModel) =>
  allRows(sheet).map((row) => row.map(({ formula: _f, date: _d, ...cell }) => (cell.hidden ? 'hidden' : { numeric: false, ...cell })))

describe('readBigXlsx', () => {
  it('shows the same as the ExcelJS path', async () => {
    const bytes = await sampleWorkbook()
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(bytes.slice().buffer)
    const expected = fromExcelJs(workbook)
    const actual = await readBigXlsx(bytes)

    expect(actual.map((s) => s.name)).toEqual(expected.map((s) => s.name))
    actual.forEach((sheet, i) => {
      expect(shown(sheet)).toEqual(shown(expected[i]))
      expect(sheet.colWidths).toEqual(expected[i].colWidths)
      expect(sheet.hiddenRows).toEqual(expected[i].hiddenRows)
      expect(sheet.hiddenCols).toEqual(expected[i].hiddenCols)
      expect(sheet.rowSpans).toEqual(expected[i].rowSpans)
      expect(sheet.rowHeights?.[8]).toBe(expected[i].rowHeights?.[8])
    })
  })

  it('is used only for large sheets', async () => {
    expect(hasBigSheet(await sampleWorkbook())).toBe(false)
  })
})
