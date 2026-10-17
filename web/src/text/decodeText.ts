export const MAX_TEXT_BYTES = 2_000_000

export interface DecodedText {
  text: string
  truncated: boolean
}

/** UTF-8 first; legacy Turkish text files are commonly Windows-1254. */
export function decodeText(bytes: Uint8Array): DecodedText {
  const truncated = bytes.byteLength > MAX_TEXT_BYTES
  const slice = truncated ? bytes.subarray(0, MAX_TEXT_BYTES) : bytes
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(slice)
  } catch {
    text = new TextDecoder('windows-1254').decode(slice)
  }
  return { text, truncated }
}

export function prettyIfJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}
