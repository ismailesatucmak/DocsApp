import { describe, expect, it } from 'vitest'
import { pageFor } from './pageSize'

describe('pageFor', () => {
  it('keeps portrait A4 when the content fits its text area', () => {
    expect(pageFor(600)).toEqual({ width: 794, minHeight: 1123 })
  })

  it('turns the page to landscape A4 for wider content such as a 7-column table', () => {
    expect(pageFor(934)).toEqual({ width: 1123, minHeight: 794 })
  })

  it('grows past landscape only when even that is too narrow', () => {
    expect(pageFor(1200)).toEqual({ width: 1352, minHeight: 794 })
  })
})
