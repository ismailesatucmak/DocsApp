// Served by the native side (DocumentPathHandler.kt).
export const DOCUMENT_URL = '/doc/current'
const SIZE_URL = '/doc/size'
/** The picture as JPEG, for camera formats the browser can't read. */
const PICTURE_URL = '/doc/picture'
const rangeUrl = (start: number, end: number) => `/doc/range/${start}/${end}`

export class DocumentLoadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DocumentLoadError'
  }
}

async function request(url: string): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store' })
  } catch {
    throw new DocumentLoadError('Dosya okunamadı.')
  }
  if (!response.ok) {
    throw new DocumentLoadError(
      response.status === 404 ? 'Dosya bulunamadı veya erişim izni yok.' : 'Dosya okunamadı.',
    )
  }
  return response
}

export async function documentSize(): Promise<number> {
  const size = Number(await (await request(SIZE_URL)).text())
  if (!Number.isSafeInteger(size) || size < 0) throw new DocumentLoadError('Dosya okunamadı.')
  return size
}

export async function readRange(start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await (await request(rangeUrl(start, end))).arrayBuffer())
}

export async function loadConvertedPicture(): Promise<Uint8Array> {
  return new Uint8Array(await (await request(PICTURE_URL)).arrayBuffer())
}

const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0]

/** Office wraps a password-protected .docx, .xlsx or .pptx in the older OLE container. */
export const isLockedPackage = (bytes: Uint8Array): boolean => OLE_MAGIC.every((byte, i) => bytes[i] === byte)

/** Changes the bytes while they arrive; [last] is true for the final, possibly empty, piece. */
export type ByteFilter = (chunk: Uint8Array, last?: boolean) => Uint8Array

interface LoadOptions {
  /** Share read so far, 0 to 1. */
  onProgress?: (fraction: number) => void
  filter?: ByteFilter
}

/** Reads the whole document into one buffer, without the second copy that `arrayBuffer()` would hold for a while. */
export async function loadDocumentBytes({ onProgress, filter }: LoadOptions = {}): Promise<Uint8Array> {
  const size = await documentSize()
  const response = await request(DOCUMENT_URL)
  if (!response.body) return new Uint8Array(await response.arrayBuffer())
  const target = new GrowingBuffer(filter ? Math.min(size, FILTERED_START_BYTES) : size)
  const reader = response.body.getReader()
  let read = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    read += value.byteLength
    target.append(filter ? filter(value) : value)
    if (size) onProgress?.(Math.min(1, read / size))
  }
  if (filter) target.append(filter(new Uint8Array(0), true))
  return target.bytes()
}

const FILTERED_START_BYTES = 4_000_000

class GrowingBuffer {
  private buffer: Uint8Array
  private length = 0

  constructor(capacity: number) {
    this.buffer = new Uint8Array(capacity)
  }

  append(chunk: Uint8Array): void {
    if (this.length + chunk.length > this.buffer.length) {
      const larger = new Uint8Array(Math.max(this.length + chunk.length, this.buffer.length * 2))
      larger.set(this.buffer.subarray(0, this.length))
      this.buffer = larger
    }
    this.buffer.set(chunk, this.length)
    this.length += chunk.length
  }

  bytes(): Uint8Array {
    return this.buffer.subarray(0, this.length)
  }
}

/** The bytes as an ArrayBuffer, copied only when they are a part of a larger one. Callers must not write to it. */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const whole = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
  return (whole ? bytes.buffer : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) as ArrayBuffer
}
