import { describe, expect, it } from 'vitest'
import { createFallbackPictureFilter } from './dropFallbackPictures'

const encode = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0))
const decode = (b: Uint8Array) => String.fromCharCode(...b)

function filter(rtf: string, pieceSize: number): string {
  const { push } = createFallbackPictureFilter()
  let out = ''
  const input = encode(rtf)
  for (let i = 0; i < input.length; i += pieceSize) out += decode(push(input.subarray(i, i + pieceSize)))
  return out + decode(push(new Uint8Array(0), true))
}

const PNG = '{\\*\\shppict{\\pict\\pngblip 89504e47}}'
const WMF = '{\\nonshppict{\\pict\\wmetafile8 0100090000}}'

describe('createFallbackPictureFilter', () => {
  // Every piece size moves the cut through a different byte of each token.
  it.each([1, 2, 3, 5, 7, 11, 13, 24, 31, 64, 1000])('drops only the fallback copy (pieces of %i bytes)', (size) => {
    expect(filter(`{\\rtf1 A${PNG}${WMF}B\\par}`, size)).toBe(`{\\rtf1 A${PNG}B\\par}`)
  })

  it.each([1, 4, 9, 1000])('is not confused by escaped braces (pieces of %i bytes)', (size) => {
    const rtf = `{\\rtf1 \\{\\\\{\\nonshppict \\} \\{ {x} \\\\}\\}son}`
    expect(filter(rtf, size)).toBe('{\\rtf1 \\{\\\\\\}son}')
  })

  it.each([1, 6, 17, 1000])('skips raw binary data that looks like braces (pieces of %i bytes)', (size) => {
    expect(filter('{\\rtf1 {\\pict\\bin5 }}{{\\}}{\\nonshppict\\bin3 }}}}son}', size)).toBe('{\\rtf1 {\\pict\\bin5 }}{{\\}}son}')
  })

  it('keeps a picture that exists only as WMF', () => {
    const rtf = '{\\rtf1 {\\pict\\wmetafile8 0100}}'
    expect(filter(rtf, 10)).toBe(rtf)
  })
})
