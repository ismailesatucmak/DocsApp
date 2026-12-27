/** How a letter is compared: without case or accents, so "sinif" finds "SINIF", "Sınıf" and "sınıf". */
export function foldChar(char: string): string {
  if (char === 'ı') return 'i'
  return char.normalize('NFD').charAt(0).toLowerCase()
}

// Latin, Greek, Cyrillic and the accented Latin block; other scripts have no case to ignore.
const FOLDED_BLOCKS: readonly (readonly [number, number])[] = [
  [0x41, 0x530],
  [0x1e00, 0x2000],
]

let variants: Map<string, string> | null = null

/** For every folded letter, all the letters that fold to it. */
function letterVariants(): Map<string, string> {
  if (variants) return variants
  variants = new Map()
  for (const [from, to] of FOLDED_BLOCKS) {
    for (let code = from; code < to; code++) {
      const char = String.fromCharCode(code)
      if (!/\p{L}/u.test(char)) continue
      const key = foldChar(char)
      variants.set(key, (variants.get(key) ?? '') + char)
    }
  }
  return variants
}

const escape = (char: string) => char.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')

/**
 * A pattern matching [query] in unchanged document text. Searching the original instead of a folded copy keeps
 * every match position valid: "İ" becomes two characters when lowercased.
 */
export function searchPattern(query: string): RegExp | null {
  const trimmed = query.trim()
  if (!trimmed) return null
  const source = trimmed
    .split(/\s+/)
    .map((word) =>
      [...word.normalize('NFC')]
        .map((char) => {
          const all = letterVariants().get(foldChar(char))
          // A separate accent or a soft hyphen may follow any letter.
          return `${all && char.length === 1 ? `[${all}]` : escape(char)}[\\u0300-\\u036f\\u00ad]*`
        })
        .join(''),
    )
    .join('\\s+')
  return new RegExp(source, 'g')
}
