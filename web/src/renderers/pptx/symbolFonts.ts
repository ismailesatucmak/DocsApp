/**
 * Office symbol fonts store pictures under ordinary letters: Wingdings "Ø" is the ➢ arrow bullet. Android has
 * none of these fonts, so the letter itself showed up. Map the characters decks use to Unicode equivalents,
 * which the system symbol fonts draw.
 */

type SymbolFont = 'Wingdings' | 'Wingdings 2' | 'Wingdings 3' | 'Symbol'

// Keyed by the character code in the font (0x20–0xFF); Office may also write it as U+F000 + code.
const MAPS: Record<SymbolFont, Record<number, string>> = {
  Wingdings: {
    0x4a: '☺', 0x4c: '☹', 0x6c: '●', 0x6d: '❍', 0x6e: '■', 0x6f: '□', 0x70: '◻', 0x71: '❑', 0x72: '❒', 0x73: '⬧', 0x74: '⧫',
    0x75: '◆', 0x76: '❖', 0x77: '⬥', 0x9f: '•', 0xa1: '○', 0xa2: '◯', 0xa4: '◉', 0xa7: '▪', 0xa8: '◻',
    0xd8: '➢', 0xdf: '←', 0xe0: '→', 0xe1: '↑', 0xe2: '↓', 0xe8: '➔', 0xef: '⇦', 0xf0: '⇨', 0xfb: '✘', 0xfc: '✔', 0xfd: '☒', 0xfe: '☑',
  },
  'Wingdings 2': {
    0x50: '✓', 0x4f: '✗', 0x97: '●', 0x98: '■', 0x9e: '◆', 0xa2: '◼', 0xa3: '▪',
  },
  'Wingdings 3': {
    0x70: '▲', 0x71: '▼', 0x74: '◀', 0x75: '▶', 0x7d: '▶', 0x7e: '◀', 0xad: '▪', 0xa4: '▸',
  },
  Symbol: {
    0xb7: '•', 0xa8: '♦', 0xa9: '♥', 0xaa: '♠', 0xa7: '♣', 0xae: '→', 0xd7: '·', 0xb0: '°',
  },
}

const FONT_NAMES = Object.keys(MAPS) as SymbolFont[]

function symbolFontOf(fontFamily: string): SymbolFont | null {
  const first = fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase()
  return FONT_NAMES.find((name) => name.toLowerCase() === first) ?? null
}

export const isSymbolFont = (fontFamily: string): boolean => symbolFontOf(fontFamily) !== null

export function mapSymbolText(fontFamily: string, text: string): string {
  const font = symbolFontOf(fontFamily)
  if (!font) return text
  const map = MAPS[font]
  return Array.from(text, (ch) => {
    const code = ch.codePointAt(0)!
    const local = code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code
    return map[local] ?? ch
  }).join('')
}

const PRIVATE_SYMBOLS = /[\uf020-\uf0ff]/g

/**
 * Symbols typed inside ordinary text ("-->" autocorrected to an arrow) keep the text's font; only the U+F0xx code
 * marks them. They come from Wingdings.
 */
export const mapInlineSymbols = (text: string): string =>
  text.replace(PRIVATE_SYMBOLS, (ch) => mapSymbolText('Wingdings', ch))

function fixInlineSymbols(root: Node): void {
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node: Node | null = root.nodeType === Node.TEXT_NODE ? root : texts.nextNode(); node; node = texts.nextNode()) {
    const text = node as Text
    const mapped = mapInlineSymbols(text.data)
    if (mapped !== text.data) text.data = mapped
  }
}

/** The renderer rewrites some lines after a slide is shown (justified text), bringing the original codes back. */
export function keepInlineSymbolsFixed(host: HTMLElement): () => void {
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'characterData') fixInlineSymbols(change.target)
      else change.addedNodes.forEach(fixInlineSymbols)
    }
  })
  observer.observe(host, { subtree: true, childList: true, characterData: true })
  return () => observer.disconnect()
}

/** System fonts with the arrows, checks and geometric shapes (Noto on Android, Segoe on Windows). */
export const SYMBOL_FALLBACK_STACK = "'Noto Sans Symbols 2', 'Noto Sans Symbols', 'Segoe UI Symbol', sans-serif"

/** Rendered width of an element's visible text in its own (unscaled) CSS px; slides are drawn scaled down. */
function textWidth(element: HTMLElement): number {
  const text = element.firstChild
  if (!text || text.nodeType !== Node.TEXT_NODE) return 0
  const range = document.createRange()
  range.setStart(text, 0)
  range.setEnd(text, (text.textContent ?? '').trimEnd().length)
  const box = element.getBoundingClientRect()
  const scale = element.offsetWidth > 0 ? box.width / element.offsetWidth : 1
  return range.getBoundingClientRect().width / (scale || 1)
}

/**
 * Fixes a rendered slide: symbol-font text becomes Unicode in system symbol fonts, and a bullet wider than
 * its hanging indent pushes the first line right, as PowerPoint does, instead of overlapping the text.
 */
export function fixSlideSymbols(slide: HTMLElement): void {
  for (const element of slide.querySelectorAll<HTMLElement>('[style*="font-family"]')) {
    const family = element.style.fontFamily
    if (!isSymbolFont(family) || element.children.length > 0) continue
    element.textContent = mapSymbolText(family, element.textContent ?? '')
    element.style.fontFamily = SYMBOL_FALLBACK_STACK
  }
  fixInlineSymbols(slide)
  for (const bullet of slide.querySelectorAll<HTMLElement>('[style*="position: absolute"][style*="width"]')) {
    const paragraph = bullet.parentElement
    // Bullets: a childless, unwrapped text box placed in the paragraph's hanging indent.
    if (!paragraph || bullet.children.length > 0 || paragraph.firstElementChild !== bullet) continue
    if (bullet.style.whiteSpace !== 'pre') continue
    const allowed = parseFloat(bullet.style.width)
    const needed = textWidth(bullet)
    if (Number.isFinite(allowed) && needed > allowed + 0.5) {
      paragraph.style.textIndent = `${(parseFloat(paragraph.style.textIndent) || 0) + needed - allowed}px`
      bullet.style.textIndent = '0' // text-indent is inherited; the bullet itself stays put
    }
  }
}
