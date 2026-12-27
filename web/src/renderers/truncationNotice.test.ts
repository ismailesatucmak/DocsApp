import { describe, expect, it } from 'vitest'
import { truncationNotice } from './SheetRenderer'

describe('truncationNotice', () => {
  it('is null when nothing was cut', () => {
    expect(truncationNotice({ colsTruncated: false })).toBeNull()
  })

  it('says how many columns are shown', () => {
    expect(truncationNotice({ colsTruncated: true })).toBe('Geniş tablo: ilk 500 sütun gösteriliyor.')
  })
})
