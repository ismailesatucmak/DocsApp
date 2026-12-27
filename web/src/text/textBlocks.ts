export interface TextBlock {
  text: string
  /** Line count and longest line, for estimating the size of a block that isn't laid out yet. */
  lines: number
  longest: number
}

const BLOCK_CHARS = 16_000
/** A single longer line (minified files) is cut into blocks anyway; the browser can't lay it out in one go. */
const MAX_BLOCK_CHARS = 64_000

/** Splits text at line ends so the browser lays out only the blocks near the screen. */
export function splitBlocks(text: string): TextBlock[] {
  const blocks: TextBlock[] = []
  for (let start = 0; start < text.length; ) {
    let end = Math.min(text.length, start + BLOCK_CHARS)
    if (end < text.length) {
      const newline = text.indexOf('\n', end)
      end = newline === -1 ? text.length : newline + 1
      if (end - start > MAX_BLOCK_CHARS) {
        end = start + MAX_BLOCK_CHARS
        // Don't separate the two halves of an emoji.
        if ((text.charCodeAt(end - 1) & 0xfc00) === 0xd800) end--
      }
    }
    blocks.push(measured(text.slice(start, end)))
    start = end
  }
  return blocks
}

function measured(text: string): TextBlock {
  let lines = 0
  let longest = 0
  for (let from = 0; from < text.length; lines++) {
    const newline = text.indexOf('\n', from)
    const end = newline === -1 ? text.length : newline
    longest = Math.max(longest, end - from)
    from = end + 1
  }
  return { text, lines, longest }
}
