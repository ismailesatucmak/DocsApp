import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { fitZoomForWidest, pageWidths } from './pageWidths'

const docx = (body: string) =>
  zipSync({ 'word/document.xml': strToU8(`<w:document xmlns:w="w"><w:body>${body}</w:body></w:document>`) })

const A4_PORTRAIT = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'
const A4_LANDSCAPE = '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/></w:sectPr>'

describe('pageWidths', () => {
  it('reads the first and the widest section page width in CSS px', () => {
    const widths = pageWidths(docx(`<w:p><w:pPr>${A4_PORTRAIT}</w:pPr></w:p>${A4_LANDSCAPE}`))!
    expect(widths.first).toBeCloseTo(793.7, 1)
    expect(widths.widest).toBeCloseTo(1122.5, 1)
  })

  it('reports equal widths for a single-orientation document', () => {
    const widths = pageWidths(docx(A4_LANDSCAPE))!
    expect(widths.first).toBe(widths.widest)
  })

  it('returns nothing it cannot read', () => {
    expect(pageWidths(new Uint8Array([1, 2, 3]))).toBeNull()
    expect(pageWidths(docx('<w:p/>'))).toBeNull()
  })
})

describe('fitZoomForWidest', () => {
  it('scales the fitted zoom so the widest page fits instead of the first', () => {
    // The editor fitted the 794px first page at 0.42; a 1123px page needs 0.42 * 794 / 1123.
    expect(fitZoomForWidest({ fitZoom: 0.42, first: 794, widest: 1123 })).toBeCloseTo(0.297, 3)
  })

  it('keeps the fitted zoom when the first page is already the widest', () => {
    expect(fitZoomForWidest({ fitZoom: 0.42, first: 1123, widest: 1123 })).toBe(0.42)
  })
})
