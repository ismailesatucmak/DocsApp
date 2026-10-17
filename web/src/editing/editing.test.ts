import { describe, expect, it } from 'vitest'
import { isUserEdit, looksLikeDocx, toBase64 } from './editing'

describe('isUserEdit', () => {
  it('counts plain edits', () => {
    expect(isUserEdit({ revision: 3 })).toBe(true)
  })

  it('ignores load, refresh and recovery passes (e.g. repagination after fonts arrive)', () => {
    expect(isUserEdit({ revision: 1, source: 'load' })).toBe(false)
    expect(isUserEdit({ revision: 2, source: 'refresh' })).toBe(false)
    expect(isUserEdit({ revision: 2, source: 'recovery' })).toBe(false)
  })
})

describe('looksLikeDocx', () => {
  it('accepts a zip with the Word main part name', () => {
    const header = new TextEncoder().encode('PK\u0003\u0004....word/document.xml....')
    expect(looksLikeDocx(header)).toBe(true)
  })

  it('rejects empty or non-zip bytes', () => {
    expect(looksLikeDocx(new Uint8Array())).toBe(false)
    expect(looksLikeDocx(new TextEncoder().encode('hello word/document.xml'))).toBe(false)
  })

  it('rejects a zip without the main document part', () => {
    expect(looksLikeDocx(new TextEncoder().encode('PK\u0003\u0004 xl/workbook.xml'))).toBe(false)
  })
})

describe('toBase64', () => {
  it('encodes bytes', () => {
    expect(toBase64(new TextEncoder().encode('Şu'))).toBe('xZ51')
  })
})
