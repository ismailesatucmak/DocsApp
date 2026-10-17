/** Mirrors docx-editor's DocumentChange; `source` is set only for non-user passes. */
export interface ChangeLike {
  revision: number
  source?: 'load' | 'refresh' | 'recovery'
}

/** Font arrival re-paginates with source "refresh"; only real edits should mark the document dirty. */
export function isUserEdit(change: ChangeLike): boolean {
  return change.source === undefined
}

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]
const MAIN_PART = new TextEncoder().encode('word/document.xml')

function indexOf(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer
    return i
  }
  return -1
}

/**
 * Cheap sanity check before bytes are allowed to replace a user's file: a zip that names the Word
 * main document part. The native side additionally keeps a backup and verifies the write.
 */
export function looksLikeDocx(bytes: Uint8Array): boolean {
  if (bytes.length < ZIP_MAGIC.length) return false
  if (!ZIP_MAGIC.every((b, i) => bytes[i] === b)) return false
  return indexOf(bytes, MAIN_PART) !== -1
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}
