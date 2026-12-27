// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { buildTables, columnEdges } from './buildTables'
import { colorTable, markTables } from './markTables'

const bytes = (text: string) => Uint8Array.from(text, (ch) => ch.charCodeAt(0))
const mark = (text: string) => {
  const marked = markTables(bytes(text))
  return { text: String.fromCharCode(...marked.bytes), rows: marked.rows }
}
const S = '\\u-8192?'
const C = '\\u-8191?\\par '
const R = '\\u-8190?\\par '

describe('markTables', () => {
  it('leaves files without tables alone', () => {
    const input = bytes('{\\rtf1 Merhaba \\cellar\\par}')
    expect(markTables(input).bytes).toBe(input)
  })

  it('ends cells and rows with marked paragraphs and reads the row definition', () => {
    const { text, rows } = mark(
      '{\\trowd\\trleft5\\clbrdrt\\brdrs\\clcbpat2\\cellx100\\clvmrg\\cellx200\\pard a\\cell b\\cell\\trowd\\trleft5\\clbrdrt\\brdrs\\clcbpat2\\cellx100\\clvmrg\\cellx200\\row}',
    )
    expect(text).toContain(`${S}\\trleft5`)
    expect(text).toContain(`a${C}b${C}`)
    expect(text.endsWith(`${R}}`)).toBe(true)
    expect(text.split(S)).toHaveLength(2)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ left: 5, cells: [{ right: 100, shade: 2, borders: { top: true, left: false } }, { right: 200, mergedUp: true }] })
  })

  it('ignores nested row definitions and picture data', () => {
    const { rows, text } = mark('{\\trowd\\cellx9\\bin5 \\row}x\\nestcell{\\*\\nesttableprops\\trowd\\cellx3\\nestrow}\\cell\\row}')
    expect(rows).toEqual([expect.objectContaining({ cells: [expect.objectContaining({ right: 9 })] })])
    expect(text).toContain('x\\tab ')
  })

  it('reads the colour table', () => {
    expect(colorTable(bytes('{\\rtf1{\\colortbl;\\red1\\green2\\blue3;}}'))[1]).toBe('rgb(1, 2, 3)')
  })
})

describe('buildTables', () => {
  const cell = (right: number, more = {}) => ({
    right,
    mergedUp: false,
    mergedLeft: false,
    shade: 0,
    borders: { top: true, right: true, bottom: true, left: true },
    ...more,
  })
  const root = (...texts: string[]) => {
    const div = document.createElement('div')
    div.replaceChildren(...texts.map((text) => Object.assign(document.createElement('div'), { textContent: text })))
    return div
  }

  it('keeps the text around a table outside it', () => {
    const el = root('once', '\ue000a\ue001', 'b1', 'b2\ue001', '\ue002', 'c\ue001', 'd\ue001', '\ue002', 'sonra')
    const row = { left: 0, height: 0, cells: [cell(1500), cell(3000)] }
    buildTables(el, [row, row], [])
    expect([...el.children].map((c) => c.tagName)).toEqual(['DIV', 'TABLE', 'DIV'])
    const table = el.querySelector('table')!
    expect([...table.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['a', 'b1b2', 'c', 'd'])
    expect(table.style.width).toBe('200px')
  })

  it('separates tables with a paragraph between them', () => {
    const el = root('\ue000a\ue001', '\ue002', 'ara', '\ue000b\ue001', '\ue002')
    const row = { left: 0, height: 0, cells: [cell(1500)] }
    buildTables(el, [row, row], [])
    expect([...el.children].map((c) => c.tagName)).toEqual(['TABLE', 'DIV', 'TABLE'])
  })

  it('spans columns and rows', () => {
    const rows = [
      { left: 0, height: 0, cells: [cell(1000), cell(3000)] },
      { left: 0, height: 0, cells: [cell(1000, { mergedUp: true }), cell(2000), cell(3010)] },
    ]
    const el = root('\ue000a\ue001', 'b\ue001', '\ue002', '\ue001', 'c\ue001', 'd\ue001', '\ue002')
    buildTables(el, rows, [])
    const cells = [...el.querySelectorAll('td')].map((td) => [td.textContent, td.colSpan, td.rowSpan])
    expect(cells).toEqual([['a', 1, 2], ['b', 2, 1], ['c', 1, 1], ['d', 1, 1]])
    expect(columnEdges(rows)).toEqual([0, 1000, 2000, 3000])
  })

  it('loses no text when a row has no definition', () => {
    const el = root('\ue000a\ue001', '\ue002')
    buildTables(el, [], [])
    expect(el.textContent).toBe('a')
  })
})
