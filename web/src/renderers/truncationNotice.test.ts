import { describe, expect, it } from 'vitest'
import { truncationNotice } from './SheetRenderer'

describe('truncationNotice', () => {
  it('is null when nothing was cut', () => {
    expect(truncationNotice({ rowsTruncated: false, colsTruncated: false })).toBeNull()
  })

  it('mentions only rows when only rows were cut', () => {
    expect(truncationNotice({ rowsTruncated: true, colsTruncated: false })).toBe('Büyük tablo: ilk 2.000 satır gösteriliyor.')
  })

  it('mentions only columns when only columns were cut', () => {
    expect(truncationNotice({ rowsTruncated: false, colsTruncated: true })).toBe('Geniş tablo: ilk 100 sütun gösteriliyor.')
  })
})
