export type TextEncoding = 'utf-8' | 'windows-1254' | 'utf-16le' | 'utf-16be'

/** UTF-8 first; legacy Turkish text files are commonly Windows-1254. Windows Notepad's "Unicode" has a UTF-16 mark. */
export function detectEncoding(bytes: Uint8Array): TextEncoding {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le'
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be'
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    // In pieces: the check needs no copy of the whole text.
    for (let i = 0; i < bytes.length; i += CHECK_BYTES) decoder.decode(bytes.subarray(i, i + CHECK_BYTES), { stream: true })
    decoder.decode()
    return 'utf-8'
  } catch {
    return 'windows-1254'
  }
}

const CHECK_BYTES = 1 << 20

export const decodeBytes = (bytes: Uint8Array, encoding: TextEncoding): string => new TextDecoder(encoding).decode(bytes)

export const decodeText = (bytes: Uint8Array): string => decodeBytes(bytes, detectEncoding(bytes))

export function prettyIfJson(text: string): string {
  if (text.length > MAX_PARSED_JSON) return indentJson(text)
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

/** Parsing needs many times the file's size in memory; longer files are indented without it. */
const MAX_PARSED_JSON = 2_000_000

/** Puts each JSON value on its own line by looking at brackets and commas only; file content is never changed. */
export function indentJson(text: string): string {
  if (!/^\s*[[{]/.test(text.slice(0, 100))) return text
  const joined: string[] = []
  let parts: string[] = []
  let depth = 0
  let from = 0
  let i = 0
  const breakAt = (end: number) => {
    parts.push(text.slice(from, end), '\n', '  '.repeat(Math.max(0, depth)))
    from = i + 1
    while (from < text.length && text.charCodeAt(from) <= 32) from++
    i = from - 1
  }
  for (; i < text.length; i++) {
    // Millions of short pieces cost far more memory than the text itself.
    if (parts.length > MAX_PARTS) {
      joined.push(parts.join(''))
      parts = []
    }
    const ch = text[i]
    if (ch === '"') {
      // Jump to the closing quote; a quote after an odd number of backslashes is part of the string.
      do {
        i = text.indexOf('"', i + 1)
        if (i === -1) return joined.join('') + parts.join('') + text.slice(from)
      } while (isEscaped(text, i))
    } else if (ch === '{' || ch === '[') {
      const close = ch === '{' ? '}' : ']'
      let next = i + 1
      while (next < text.length && text.charCodeAt(next) <= 32) next++
      if (text[next] === close) {
        i = next
        continue
      }
      depth++
      breakAt(i + 1)
    } else if (ch === '}' || ch === ']') {
      depth--
      const end = i
      parts.push(text.slice(from, end).trimEnd(), '\n', '  '.repeat(Math.max(0, depth)))
      from = end
    } else if (ch === ',') breakAt(i + 1)
  }
  parts.push(text.slice(from))
  return joined.join('') + parts.join('')
}

const MAX_PARTS = 50_000

function isEscaped(text: string, quote: number): boolean {
  let slashes = 0
  while (text[quote - 1 - slashes] === '\\') slashes++
  return slashes % 2 === 1
}
