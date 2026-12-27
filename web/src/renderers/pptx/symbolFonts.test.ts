import { describe, expect, it } from 'vitest'
import { isSymbolFont, mapInlineSymbols, mapSymbolText } from './symbolFonts'

describe('mapSymbolText', () => {
  it('maps the Wingdings bullets seen in decks to Unicode', () => {
    expect(mapSymbolText('Wingdings', 'Ø')).toBe('➢')
    expect(mapSymbolText('Wingdings', 'ü§qv')).toBe('✔▪❑❖')
    expect(mapSymbolText('Wingdings', 'l')).toBe('●')
  })

  it('accepts private-use code points (U+F0xx) as Office writes them', () => {
    expect(mapSymbolText('Wingdings 3', '')).toBe('▪')
    expect(mapSymbolText('Wingdings', '')).toBe('➢')
  })

  it('reads the font name from a CSS font-family list', () => {
    expect(mapSymbolText('"Wingdings 3", sans-serif', '}')).toBe('▶')
  })

  it('keeps characters it has no mapping for, and keeps spaces', () => {
    expect(mapSymbolText('Wingdings', 'Ø ')).toBe('➢ ')
    expect(mapSymbolText('Wingdings', '\u0001')).toBe('\u0001')
  })

  it('maps Symbol bullets', () => {
    expect(mapSymbolText('Symbol', '·')).toBe('•')
  })
})

describe('mapInlineSymbols', () => {
  it('turns autocorrected arrows inside normal text into Unicode arrows', () => {
    expect(mapInlineSymbols('Akıllı ev \uf0e0 veri')).toBe('Akıllı ev → veri')
  })

  it('leaves ordinary text alone', () => {
    expect(mapInlineSymbols('Ø lü')).toBe('Ø lü')
  })
})

describe('isSymbolFont', () => {
  it('recognizes symbol fonts in a font-family list', () => {
    expect(isSymbolFont('Wingdings')).toBe(true)
    expect(isSymbolFont('"Wingdings 2", serif')).toBe(true)
    expect(isSymbolFont('Symbol')).toBe(true)
    expect(isSymbolFont('Tw Cen MT')).toBe(false)
  })
})
