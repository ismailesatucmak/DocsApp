import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { latinFontsInPptx, OFFICE_SUBSTITUTES } from './officeFonts'

const THEME = `<a:theme><a:themeElements><a:fontScheme>
  <a:majorFont><a:latin typeface="Tw Cen MT Condensed"/><a:font script="Hebr" typeface="Times New Roman"/></a:majorFont>
  <a:minorFont><a:latin typeface="Tw Cen MT"/></a:minorFont>
</a:fontScheme></a:themeElements></a:theme>`

describe('latinFontsInPptx', () => {
  it('collects Latin typefaces from themes and slides, not per-script fallbacks', () => {
    const bytes = zipSync({
      'ppt/theme/theme1.xml': strToU8(THEME),
      'ppt/slides/slide1.xml': strToU8('<p:sld><a:r><a:rPr><a:latin typeface="Calibri"/></a:rPr></a:r><a:latin typeface="+mj-lt"/></p:sld>'),
      'ppt/media/image1.png': new Uint8Array([1, 2, 3]),
    })
    expect([...latinFontsInPptx(bytes)].sort()).toEqual(['Calibri', 'Tw Cen MT', 'Tw Cen MT Condensed'])
  })

  it('returns nothing for unreadable input', () => {
    expect(latinFontsInPptx(new Uint8Array([9, 9])).size).toBe(0)
  })
})

describe('OFFICE_SUBSTITUTES', () => {
  it('covers the Office defaults and the fonts seen in real decks', () => {
    for (const family of ['Aptos', 'Aptos Display', 'Calibri', 'Arial', 'Times New Roman', 'Cambria', 'Tw Cen MT', 'Tw Cen MT Condensed']) {
      expect(OFFICE_SUBSTITUTES[family]?.length, family).toBe(4)
    }
  })
})
