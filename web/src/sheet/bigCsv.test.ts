import { describe, expect, it } from 'vitest'
import { readCsv } from './bigCsv'
import { parseWorkbook } from './parseWorkbook'

const utf8 = (text: string) => new TextEncoder().encode(text)
const cells = (text: string, delimiter = ',') => {
  const { rows } = readCsv(utf8(text), delimiter)
  return Array.from({ length: rows.length }, (_, r) => rows.at(r)!.map((c) => c.text))
}

describe('readCsv', () => {
  it('keeps separators and line breaks inside quotes', () => {
    expect(cells('a,"b,1\nb2"\r\n"c ""x""",d')).toEqual([['a', 'b,1\nb2'], ['c "x"', 'd']])
  })

  it('treats a quote in the middle of a cell as text', () => {
    expect(cells('5" boru,1\n6" boru,2')).toEqual([['5" boru', '1'], ['6" boru', '2']])
  })

  it('does not swallow the file when a quote is never closed', () => {
    expect(cells('a,b\n"c,d\ne,f')).toHaveLength(3)
  })

  it('fills short rows up to the widest one', () => {
    expect(cells('a\nb,c,d')).toEqual([['a', '', ''], ['b', 'c', 'd']])
  })
})

describe('parseWorkbook (csv variants)', () => {
  it("follows Excel's sep= hint and leaves it out", async () => {
    const { sheets } = await parseWorkbook(utf8('sep=|\r\na|b\r\n'), 'csv')
    expect(sheets[0].rows.at(0)!.map((c) => c.text)).toEqual(['a', 'b'])
  })

  it('reads tab separated files, also in UTF-16 as Excel writes them', async () => {
    const text = '\ufeffŞehir\tNüfus\nİzmir\t4\n'
    const utf16 = new Uint8Array(new Uint16Array([...text].map((ch) => ch.charCodeAt(0))).buffer)
    const { sheets } = await parseWorkbook(utf16, 'tsv')
    expect(sheets[0].rows.at(1)!.map((c) => c.text)).toEqual(['İzmir', '4'])
  })
})
