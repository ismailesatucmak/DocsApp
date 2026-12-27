import { describe, expect, it } from 'vitest'
import { decodeText, indentJson, prettyIfJson } from './decodeText'

describe('decodeText', () => {
  it('decodes UTF-8 and strips the BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('Çağrı')])
    expect(decodeText(bytes)).toBe('Çağrı')
  })

  it('falls back to Windows-1254 for legacy Turkish files', () => {
    // "şİğ" in Windows-1254: 0xFE 0xDD 0xF0 — invalid as UTF-8.
    expect(decodeText(new Uint8Array([0xfe, 0xdd, 0xf0]))).toBe('şİğ')
  })

  it('reads UTF-16 files saved by Windows Notepad', () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x5e, 0x01, 0x61, 0x00]))).toBe('Şa')
  })

  it('accepts a character cut by the piecewise UTF-8 check', () => {
    const text = 'a'.repeat((1 << 20) - 1) + 'ş'
    expect(decodeText(new TextEncoder().encode(text))).toBe(text)
  })
})

describe('prettyIfJson', () => {
  it('indents valid JSON', () => {
    expect(prettyIfJson('{"a":1}')).toBe('{\n  "a": 1\n}')
  })

  it('returns invalid JSON unchanged', () => {
    expect(prettyIfJson('{a:')).toBe('{a:')
  })
})

describe('indentJson', () => {
  it('matches the parsed result, including tricky strings and empty groups', () => {
    const value = { a: [1, 2, { b: 'x,{"[\\' }], bos: {}, dizi: [], 'k"ey': 'son\\"', n: null, ic: [[], [1]] }
    const expected = JSON.stringify(value, null, 2)
    expect(indentJson(JSON.stringify(value)).replace(/":(?=\S)/g, '": ')).toBe(expected)
  })

  it('does not add blank lines to JSON that is already indented', () => {
    const text = JSON.stringify({ a: [1, { b: 2 }], c: 3 }, null, 2)
    expect(indentJson(text)).toBe(text)
  })

  it('loses nothing when the file is cut off', () => {
    expect(indentJson('{"a":"yarım').replace(/\s/g, '')).toBe('{"a":"yarım')
  })
})
