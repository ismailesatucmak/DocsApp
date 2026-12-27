import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { normalizeStyles, normalizeStylesXml } from './normalizeStyles'
import { parseWorkbook } from './parseWorkbook'
import type { SheetCell } from './sheetModel'

/** A workbook whose fonts spell out every flag, as JasperReports does: `<strike val="false"/>`. */
async function workbookWithExplicitFlags(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Rapor')
  ws.getCell('A1').value = 'Başlık'
  ws.getCell('A1').font = { bold: true, size: 12 }
  ws.getCell('A2').value = 'Düz'
  ws.getCell('A2').font = { size: 10 }
  const files = unzipSync(new Uint8Array(await wb.xlsx.writeBuffer()))
  const styles = strFromU8(files['xl/styles.xml'])
    .replace(/<b\/>/g, '<b val="true"/>')
    .replace(/<sz val="12"\/>/, '<sz val="12"/><i val="false"/><u val="none"/><strike val="false"/>')
    .replace(/<sz val="10"\/>/, '<sz val="10"/><b val="0"/><i val="false"/><u val="none"/><strike val="false"></strike>')
  return zipSync({ ...files, 'xl/styles.xml': strToU8(styles) })
}

describe('normalizeStylesXml', () => {
  it('drops flags that are switched off', () => {
    const xml = '<font><b val="0"/><i val="false"/><u val="none"/><strike val="false"></strike><sz val="10"/></font>'
    expect(normalizeStylesXml(xml)).toBe('<font><sz val="10"/></font>')
  })

  it('keeps flags that are switched on', () => {
    const xml = '<font><b/><i val="1"/><strike val="true"/><u val="double"/></font>'
    expect(normalizeStylesXml(xml)).toBe(xml)
  })
})

describe('normalizeStyles', () => {
  it('returns the same bytes when nothing needs fixing', async () => {
    const wb = new ExcelJS.Workbook()
    wb.addWorksheet('A').getCell('A1').value = 1
    const bytes = new Uint8Array(await wb.xlsx.writeBuffer())
    expect(normalizeStyles(bytes)).toBe(bytes)
  })
})

describe('parseWorkbook (xlsx with explicit false flags)', () => {
  it('does not strike, underline or slant plain text', async () => {
    const { sheets } = await parseWorkbook(await workbookWithExplicitFlags(), 'xlsx')
    const [[title], [plain]] = sheets[0].rows as SheetCell[][]
    expect(title.style).toEqual({ bold: true, fontSize: 12 })
    expect(plain.style).toEqual({ fontSize: 10 })
  })
})
