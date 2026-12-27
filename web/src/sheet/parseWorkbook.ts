import type ExcelJS from 'exceljs'
import { strFromU8, unzipSync } from 'fflate'
import { toArrayBuffer } from '../documentSource'
import { decodeBytes, detectEncoding } from '../text/decodeText'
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

const CSV_DELIMITERS = [',', ';', '\t']
const HEADER_BYTES = 64_000

/** Picks the separator that appears most on the header line (Turkish Excel exports use ";"). */
export function sniffDelimiter(header: string): string {
  const count = (ch: string) => header.split(ch).length - 1
  return CSV_DELIMITERS.reduce((best, ch) => (count(ch) > count(best) ? ch : best))
}

async function parseCsv(bytes: Uint8Array, ext: string): Promise<SheetModel> {
  const { readCsv } = await import('./bigCsv')
  const header = decodeBytes(bytes.subarray(0, HEADER_BYTES), detectEncoding(bytes)).split('\n', 1)[0].trimEnd()
  // Excel's own hint, a first line like "sep=;", is not part of the table.
  const hint = /^sep=(.)$/.exec(header)?.[1]
  const start = hint ? bytes.indexOf(0x0a) + 1 : 0
  return readCsv(bytes.subarray(start), hint ?? (ext === 'tsv' ? '\t' : sniffDelimiter(header)))
}

export async function parseWorkbook(bytes: Uint8Array, ext: string): Promise<ParsedWorkbook> {
  if (ext === 'csv' || ext === 'tsv') return { sheets: [await parseCsv(bytes, ext)] }
  if (EXCELJS_EXTENSIONS.has(ext)) {
    const { hasBigSheet, readBigXlsx } = await import('./bigXlsx')
    if (hasBigSheet(bytes)) return { sheets: await readBigXlsx(bytes) }
    // ExcelJS keeps fills, fonts and alignment; SheetJS Community drops styles.
    const [{ default: ExcelJS }, { fromExcelJs }] = await Promise.all([import('exceljs'), import('./sheetModel')])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(toArrayBuffer(normalizeStyles(bytes)))
    return {
      sheets: fromExcelJs(workbook),
      excel: ext === 'xlsx' ? workbook : undefined,
      staleFormulas: requestsFullCalc(bytes),
    }
  }
  const [XLSX, { fromSheetJs }] = await Promise.all([import('xlsx'), import('./sheetModel')])
  return { sheets: fromSheetJs(XLSX.read(bytes, { type: 'array', cellDates: true, dense: true })) }
}

/** Same package format; only plain .xlsx is offered for editing, since a save would have to keep macros and types. */
const EXCELJS_EXTENSIONS = new Set(['xlsx', 'xlsm', 'xltx', 'xltm'])
