import { PDFDataRangeTransport } from 'pdfjs-dist'
import { readRange } from '../../documentSource'

/** Larger than pdf.js's 64 KB: each piece is a round trip to the native side. */
export const RANGE_CHUNK_BYTES = 262_144

/** Hands pdf.js the parts of the file it asks for, read from disk on demand. */
export class DiskRange extends PDFDataRangeTransport {
  private stopped = false

  constructor(size: number) {
    super(size, null)
  }

  override requestDataRange(begin: number, end: number): void {
    readRange(begin, end)
      .then((bytes) => {
        if (!this.stopped) this.onDataRange(begin, bytes)
      })
      .catch((error: unknown) => console.error(`pdf range ${begin}-${end} failed`, error))
  }

  override abort(): void {
    this.stopped = true
  }
}
