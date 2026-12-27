import type ExcelJS from 'exceljs'
import { strFromU8, unzipSync } from 'fflate'
import { decodeText } from '../text/decodeText'
import { normalizeStyles } from './normalizeStyles'
import type { SheetModel } from './sheetModel'

export interface ParsedWorkbook {
  sheets: SheetModel[]
  /** Kept for .xlsx so edits can read the raw value and number format of a cell. */
  excel?: ExcelJS.Workbook
  /**
   * The workbook asks for a full recalculation on open (set by our saves; Excel clears it when it saves),
   * so the cached formula results we show may be out of date.
   */
  staleFormulas?: boolean
}

function requestsFullCalc(bytes: Uint8Array): boolean {
  try {
    const files = unzipSync(bytes, { filter: (file) => file.name === 'xl/workbook.xml' })
    const workbook = files['xl/workbook.xml']
    return !!workbook && /<calcPr\b[^>]*\sfullCalcOnLoad="(?:1|true)"/.test(strFromU8(workbook))
  } catch {
    return false
  }
}

/** Picks "," or ";" by which appears more often on the header line (Turkish Excel exports use ";"). */
function sniffDelimiter(text: string): string {
  const header = text.slice(0, text.indexOf('\n') === -1 ? undefined : text.indexOf('\n'))
  const count = (ch: string) => header.split(ch).length - 1
  return count(';') > count(',') ? ';' : ','
}

export async function parseWorkbook(bytes: Uint8Array, ext: string): Promise<ParsedWorkbook> {
  if (ext === 'xlsx') {
    // ExcelJS keeps fills, fonts and alignment; SheetJS Community drops styles.
    const [{ default: ExcelJS }, { fromExcelJs }] = await Promise.all([import('exceljs'), import('./sheetModel')])
    const workbook = new ExcelJS.Workbook()
    const readable = normalizeStyles(bytes)
    await workbook.xlsx.load(
      readable.buffer.slice(readable.byteOffset, readable.byteOffset + readable.byteLength) as ArrayBuffer,
    )
    return { sheets: fromExcelJs(workbook), excel: workbook, staleFormulas: requestsFullCalc(bytes) }
  }
  const [XLSX, { fromSheetJs }] = await Promise.all([import('xlsx'), import('./sheetModel')])
  if (ext === 'csv') {
    // SheetJS reads BOM-less UTF-8 CSV as Latin-1; decode ourselves (UTF-8, then Windows-1254).
    const { text } = decodeText(bytes)
    return { sheets: fromSheetJs(XLSX.read(text, { type: 'string', FS: sniffDelimiter(text), raw: true })) }
  }
  return { sheets: fromSheetJs(XLSX.read(bytes, { type: 'array', cellDates: true })) }
}
