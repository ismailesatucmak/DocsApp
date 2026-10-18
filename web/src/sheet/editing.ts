import { isCalendarFormat } from './sheetModel'

export type CellInput = { kind: 'empty' } | { kind: 'number'; value: number } | { kind: 'text'; value: string }

const TURKISH_NUMBER = /^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+,\d+$/
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/
const PERCENT = /^%\s*(.+)$|^(.+?)\s*%$/
const DATE = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)
const MS_PER_DAY = 86_400_000

/** Excel's limit for the characters in one cell. */
export const MAX_CELL_TEXT = 32767

function toNumber(raw: string): number | null {
  const text = raw.trim()
  if (/^-?0\d/.test(text)) return null // keep "00123" (codes, phone numbers) as text
  const n = TURKISH_NUMBER.test(text)
    ? Number(text.replace(/\./g, '').replace(',', '.'))
    : PLAIN_NUMBER.test(text)
      ? Number(text)
      : null
  // A 400-digit paste would become Infinity, which is not a valid cell value.
  return n !== null && Number.isFinite(n) ? n : null
}

/** "18.10.2026" → Excel date serial, or null when it is not a real calendar date. */
function toDateSerial(text: string): number | null {
  const match = DATE.exec(text)
  if (!match) return null
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const ms = Date.UTC(year, month - 1, day)
  const date = new Date(ms)
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1) return null
  return (ms - EXCEL_EPOCH_MS) / MS_PER_DAY
}

/**
 * Interprets what the user typed into a cell. Numbers may use Turkish separators; "%12,5" becomes 0.125.
 * "18.10.2026" becomes a date only in a cell already formatted as a date: editing never changes styles.
 * Input starting with "=" stays text: editing never creates formulas.
 */
export function parseCellInput(input: string, options: { dateCell?: boolean } = {}): CellInput {
  const text = input.trim()
  if (!text) return { kind: 'empty' }
  if (options.dateCell) {
    const serial = toDateSerial(text)
    if (serial !== null) return { kind: 'number', value: serial }
  }
  const percent = PERCENT.exec(text)
  if (percent) {
    const n = toNumber(percent[1] ?? percent[2])
    if (n !== null) return { kind: 'number', value: Math.round(n * 1e9) / 1e11 }
  }
  const n = toNumber(text)
  return n === null ? { kind: 'text', value: input.slice(0, MAX_CELL_TEXT) } : { kind: 'number', value: n }
}

const decimalComma = (n: number) => String(n).replace('.', ',')
const pad = (n: number) => String(n).padStart(2, '0')

function formatDate(ms: number): string {
  const date = new Date(ms)
  return `${pad(date.getUTCDate())}.${pad(date.getUTCMonth() + 1)}.${date.getUTCFullYear()}`
}

/** The text an edit box starts with for a cell value; parseCellInput reads it back to the same value. */
export function editableText(value: unknown, numFmt: string | undefined): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return formatDate(value.getTime())
  if (typeof value === 'number') {
    if (isCalendarFormat(numFmt)) return formatDate(EXCEL_EPOCH_MS + Math.floor(value) * MS_PER_DAY)
    if (numFmt?.includes('%')) return `%${decimalComma(Math.round(value * 1e11) / 1e9)}`
    return decimalComma(value)
  }
  return String(value)
}
