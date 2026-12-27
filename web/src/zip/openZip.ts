import { strFromU8, unzipSync } from 'fflate'

export interface ZipReader {
  names: ReadonlySet<string>
  /** Unpacks one entry; null when there is none by that name. */
  read(name: string): Uint8Array | null
  text(name: string): string | null
}

/** Reads entries one at a time, so a package full of pictures is never unpacked as a whole. */
export function openZip(bytes: Uint8Array): ZipReader {
  const names = new Set<string>()
  unzipSync(bytes, {
    filter: ({ name }) => {
      names.add(name)
      return false
    },
  })
  const read = (name: string) => (names.has(name) ? unzipSync(bytes, { filter: (file) => file.name === name })[name] : null)
  return {
    names,
    read,
    text: (name) => {
      const entry = read(name)
      return entry && strFromU8(entry).replace(/^\ufeff/, '')
    },
  }
}
