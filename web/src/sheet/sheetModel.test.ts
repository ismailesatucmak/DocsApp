import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import * as XLSX from 'xlsx'
import { fromExcelJs, fromSheetJs, resolveColor, MAX_ROWS } from './sheetModel'

async function excelJsWorkbook(build: (ws: ExcelJS.Worksheet) => void): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook()
  build(wb.addWorksheet('Satışlar'))
  // Round-trip through bytes so the test exercises the same parsing path as real files.
  const bytes = await wb.xlsx.writeBuffer()
  const loaded = new ExcelJS.Workbook()
  await loaded.xlsx.load(bytes as ArrayBuffer)
  return loaded
}

describe('fromExcelJs', () => {
  it('keeps sheet names and cell text', async () => {
    const wb = await excelJsWorkbook((ws) => {
      ws.getCell('A1').value = 'Bölge'
      ws.getCell('B1').value = 'Satış'
    })
    const [sheet] = fromExcelJs(wb)
    expect(sheet.name).toBe('Satışlar')
    expect(sheet.rows[0].map((c) => c.text)).toEqual(['Bölge', 'Satış'])
  })

  it('formats numbers with their number format', async () => {
    const wb = await excelJsWorkbook((ws) => {
      const cell = ws.getCell('A1')
      cell.value = 1234.5
      cell.numFmt = '#,##0.00'
    })
    expect(fromExcelJs(wb)[0].rows[0][0].text).toBe('1.234,50')
  })

  it('keeps date formats untouched by Turkish separator swap', async () => {
    const wb = await excelJsWorkbook((ws) => {
      const cell = ws.getCell('A1')
      cell.value = new Date(Date.UTC(2026, 9, 17))
      cell.numFmt = 'dd.mm.yyyy'
    })
    expect(fromExcelJs(wb)[0].rows[0][0].text).toBe('17.10.2026')
  })

  it('localizes percentages', async () => {
    const wb = await excelJsWorkbook((ws) => {
      const cell = ws.getCell('A1')
      cell.value = 0.0625
      cell.numFmt = '0.0%'
    })
    expect(fromExcelJs(wb)[0].rows[0][0].text).toBe('6,3%')
  })

  it('shows formula results, not formulas', async () => {
    const wb = await excelJsWorkbook((ws) => {
      ws.getCell('A1').value = 2
      ws.getCell('A2').value = { formula: 'A1*2', result: 4 }
    })
    expect(fromExcelJs(wb)[0].rows[1][0].text).toBe('4')
  })

  it('flags formula and date cells for editing', async () => {
    const wb = await excelJsWorkbook((ws) => {
      ws.getCell('A1').value = 2
      ws.getCell('A2').value = { formula: 'A1*2', result: 4 }
      ws.getCell('A3').value = 46313
      ws.getCell('A3').numFmt = 'dd/mm/yyyy'
    })
    const [sheet] = fromExcelJs(wb)
    expect(sheet.hasFormulas).toBe(true)
    expect(sheet.rows[0][0]).not.toHaveProperty('formula')
    expect(sheet.rows[1][0].formula).toBe(true)
    expect(sheet.rows[2][0].date).toBe(true)
    // "/" in a format code is the locale's date separator: "." in Turkish.
    expect(sheet.rows[2][0].text).toBe('18.10.2026')
  })

  it('maps bold, fill color and alignment to cell style', async () => {
    const wb = await excelJsWorkbook((ws) => {
      const cell = ws.getCell('A1')
      cell.value = 'Başlık'
      cell.font = { bold: true, color: { argb: 'FF0F766E' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4F1' } }
      cell.alignment = { horizontal: 'center' }
    })
    expect(fromExcelJs(wb)[0].rows[0][0].style).toMatchObject({
      bold: true,
      color: '#0F766E',
      background: '#E6F4F1',
      align: 'center',
    })
  })

  it('turns merged ranges into spans and hides covered cells', async () => {
    const wb = await excelJsWorkbook((ws) => {
      ws.getCell('A1').value = 'Birleşik'
      ws.mergeCells('A1:B2')
    })
    const { rows } = fromExcelJs(wb)[0]
    expect(rows[0][0]).toMatchObject({ text: 'Birleşik', colSpan: 2, rowSpan: 2 })
    expect(rows[0][1].hidden).toBe(true)
    expect(rows[1][0].hidden).toBe(true)
  })

  it('caps very large sheets and flags truncation', async () => {
    const wb = await excelJsWorkbook((ws) => {
      for (let r = 1; r <= MAX_ROWS + 5; r++) ws.getCell(r, 1).value = r
    })
    const [sheet] = fromExcelJs(wb)
    expect(sheet.rows).toHaveLength(MAX_ROWS)
    expect(sheet.rowsTruncated).toBe(true)
    expect(sheet.colsTruncated).toBe(false)
  })

  it('reads vertical alignment, row heights, hidden rows and hidden columns', async () => {
    const wb = await excelJsWorkbook((ws) => {
      ws.getCell('A1').value = 'x'
      ws.getCell('A1').alignment = { vertical: 'middle' }
      ws.getCell('C3').value = 'y'
      ws.getRow(1).height = 30
      ws.getCell('A2').value = 'gizli'
      ws.getRow(2).hidden = true
      ws.getColumn(2).hidden = true
    })
    const [sheet] = fromExcelJs(wb)
    expect(sheet.rows[0][0].style?.verticalAlign).toBe('middle')
    expect(sheet.rowHeights?.[0]).toBe(40)
    expect([...sheet.hiddenRows!]).toEqual([1])
    expect([...sheet.hiddenCols!]).toEqual([1])
  })

  it("draws a neighbour's left or top border on the shared edge, also around merged cells", async () => {
    const wb = await excelJsWorkbook((ws) => {
      ws.getCell('A1').value = 'birleşik'
      ws.mergeCells('A1:B1')
      ws.getCell('C1').border = { left: { style: 'medium', color: { argb: 'FFFF0000' } } }
      ws.getCell('A2').border = { top: { style: 'thin' } }
    })
    const [merged] = fromExcelJs(wb)[0].rows[0]
    expect(merged.edgeRight).toEqual({ width: 2, line: 'solid', color: '#FF0000' })
    expect(merged.edgeBottom).toEqual({ width: 1, line: 'solid' })
  })
})

describe('resolveColor (plain RGB)', () => {
  it('accepts six-digit colours without alpha', () => {
    expect(resolveColor({ argb: 'C0C0C0' })).toBe('#C0C0C0')
  })
})

describe('fromSheetJs', () => {
  it('reads values and merges from legacy formats', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Başlık', null],
      ['a', 'b'],
    ])
    ws['!merges'] = [XLSX.utils.decode_range('A1:B1')]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Sayfa1')
    const [sheet] = fromSheetJs(wb)
    expect(sheet.name).toBe('Sayfa1')
    expect(sheet.rows[0][0]).toMatchObject({ text: 'Başlık', colSpan: 2 })
    expect(sheet.rows[0][1].hidden).toBe(true)
    expect(sheet.rows[1].map((c) => c.text)).toEqual(['a', 'b'])
  })
})

describe('resolveColor', () => {
  it('reads ARGB and drops the alpha byte', () => {
    expect(resolveColor({ argb: 'FF2563EB' })).toBe('#2563EB')
  })

  it('maps default Office theme colors', () => {
    expect(resolveColor({ theme: 4 })).toBe('#4472C4')
  })

  it('returns undefined for missing colors', () => {
    expect(resolveColor(undefined)).toBeUndefined()
  })
})
