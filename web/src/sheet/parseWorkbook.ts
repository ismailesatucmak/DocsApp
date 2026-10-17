import { decodeText } from '../text/decodeText'
import type { SheetModel } from './sheetModel'

/** Picks "," or ";" by which appears more often on the header line (Turkish Excel exports use ";"). */
function sniffDelimiter(text: string): string {
  const header = text.slice(0, text.indexOf('\n') === -1 ? undefined : text.indexOf('\n'))
  const count = (ch: string) => header.split(ch).length - 1
  return count(';') > count(',') ? ';' : ','
}

export async function parseWorkbook(bytes: Uint8Array, ext: string): Promise<SheetModel[]> {
  if (ext === 'xlsx') {
    // ExcelJS keeps fills, fonts and alignment; SheetJS Community drops styles.
    const [{ default: ExcelJS }, { fromExcelJs }] = await Promise.all([import('exceljs'), import('./sheetModel')])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    return fromExcelJs(workbook)
  }
  const [XLSX, { fromSheetJs }] = await Promise.all([import('xlsx'), import('./sheetModel')])
  if (ext === 'csv') {
    // SheetJS reads BOM-less UTF-8 CSV as Latin-1; decode ourselves (UTF-8, then Windows-1254).
    const { text } = decodeText(bytes)
    return fromSheetJs(XLSX.read(text, { type: 'string', FS: sniffDelimiter(text), raw: true }))
  }
  return fromSheetJs(XLSX.read(bytes, { type: 'array', cellDates: true }))
}
