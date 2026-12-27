const OPEN = 0x7b
const CLOSE = 0x7d
const BACKSLASH = 0x5c
const FALLBACK = [...'\\nonshppict'].map((ch) => ch.charCodeAt(0))
const BIN = [...'bin'].map((ch) => ch.charCodeAt(0))
/** Enough to see `{\nonshppict` or `\bin1234567890 ` whole; anything cut off waits for the next piece. */
const LOOKAHEAD = 24

const isLetter = (b: number) => (b >= 97 && b <= 122) || (b >= 65 && b <= 90)
const isDigit = (b: number) => b >= 48 && b <= 57

/**
 * Removes `{\nonshppict …}` groups from an RTF while it is being read. Word writes every picture twice: once as
 * PNG/JPEG and once more, uncompressed, for programs from the nineties. In real files the second copy is over 90%
 * of the bytes, and we never show it. A picture that exists only as WMF is not in such a group and stays.
 */
export function createFallbackPictureFilter() {
  let carry = new Uint8Array(0)
  let skipDepth = 0
  let binary = 0

  /** [last]: no more input follows, so nothing may be held back. */
  function push(chunk: Uint8Array, last = false): Uint8Array {
    const input = new Uint8Array(carry.length + chunk.length)
    input.set(carry)
    input.set(chunk, carry.length)
    const limit = last ? input.length : Math.max(0, input.length - LOOKAHEAD)
    const out = new Uint8Array(input.length)
    let size = 0
    let i = 0
    let keptFrom = 0
    const keepUntil = (end: number) => {
      if (end <= keptFrom) return
      out.set(input.subarray(keptFrom, end), size)
      size += end - keptFrom
    }

    while (i < limit) {
      if (binary > 0) {
        const step = Math.min(binary, input.length - i)
        binary -= step
        i += step
        continue
      }
      const b = input[i]
      if (b === BACKSLASH) {
        const length = binaryLength(input, i)
        if (length) {
          i = length.dataStart
          binary = length.bytes
        } else i += 2
      } else if (b === OPEN) {
        if (skipDepth > 0) skipDepth++
        else if (isFallbackGroup(input, i)) {
          keepUntil(i)
          skipDepth = 1
        }
        i++
      } else if (b === CLOSE) {
        i++
        if (skipDepth > 0 && --skipDepth === 0) keptFrom = i
      } else i++
    }
    // A token may end past the limit, but past the input only when the file itself is cut off.
    const consumed = Math.min(i, input.length)
    if (skipDepth === 0) keepUntil(consumed)
    carry = input.slice(consumed)
    return out.subarray(0, size)
  }

  return { push }
}

function isFallbackGroup(input: Uint8Array, open: number): boolean {
  return FALLBACK.every((b, k) => input[open + 1 + k] === b) && !isLetter(input[open + 1 + FALLBACK.length])
}

/** `\binN `: N raw bytes follow that may look like braces. */
function binaryLength(input: Uint8Array, slash: number): { dataStart: number; bytes: number } | null {
  if (!BIN.every((b, k) => input[slash + 1 + k] === b)) return null
  let i = slash + 1 + BIN.length
  let bytes = 0
  if (!isDigit(input[i])) return null
  for (; isDigit(input[i]); i++) bytes = bytes * 10 + (input[i] - 48)
  return { dataStart: input[i] === 0x20 ? i + 1 : i, bytes }
}
