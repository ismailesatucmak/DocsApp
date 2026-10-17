import { describe, expect, it } from 'vitest'
import { decodeText, prettyIfJson, MAX_TEXT_BYTES } from './decodeText'

describe('decodeText', () => {
  it('decodes UTF-8 and strips the BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('Çağrı')])
    expect(decodeText(bytes)).toEqual({ text: 'Çağrı', truncated: false })
  })

  it('falls back to Windows-1254 for legacy Turkish files', () => {
    // "şİğ" in Windows-1254: 0xFE 0xDD 0xF0 — invalid as UTF-8.
    expect(decodeText(new Uint8Array([0xfe, 0xdd, 0xf0])).text).toBe('şİğ')
  })

  it('truncates very large files', () => {
    const result = decodeText(new Uint8Array(MAX_TEXT_BYTES + 10).fill(0x61))
    expect(result.truncated).toBe(true)
    expect(result.text).toHaveLength(MAX_TEXT_BYTES)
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
