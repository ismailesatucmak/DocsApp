import { describe, expect, it } from 'vitest'
import { parseWorkbook } from './parseWorkbook'

const utf8 = (text: string) => new TextEncoder().encode(text)

describe('parseWorkbook (csv)', () => {
  it('reads UTF-8 CSV without BOM as Turkish text', async () => {
    const {
      sheets: [sheet],
    } = await parseWorkbook(utf8('Ad,Şehir\nAyşe,İzmir\n'), 'csv')
    expect(sheet.rows.at(1)!.map((c) => c.text)).toEqual(['Ayşe', 'İzmir'])
  })

  it('reads semicolon-separated CSV exported by Turkish Excel', async () => {
    const {
      sheets: [sheet],
    } = await parseWorkbook(utf8('Ad;Tutar\nÇiğdem;12,5\n'), 'csv')
    expect(sheet.rows.at(1)!.map((c) => c.text)).toEqual(['Çiğdem', '12,5'])
  })

  it('falls back to Windows-1254 for legacy CSV', async () => {
    // "Şişli" in Windows-1254
    const {
      sheets: [sheet],
    } = await parseWorkbook(new Uint8Array([0xde, 0x69, 0xfe, 0x6c, 0x69]), 'csv')
    expect(sheet.rows.at(0)![0].text).toBe('Şişli')
  })
})
