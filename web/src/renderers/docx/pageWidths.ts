import { strFromU8, unzipSync } from 'fflate'

const TWIPS_PER_PX = 15 // 1440 twips per inch, 96 CSS px per inch
const PAGE_SIZE = /<w:pgSz\b[^>]*\bw:w="(\d+)"/g

export interface PageWidths {
  /** Width of the first section's pages, CSS px at 100%. */
  first: number
  /** Width of the widest section's pages, e.g. a landscape section after portrait ones. */
  widest: number
}

/** Section page widths from word/document.xml, or null when the package has none we can read. */
export function pageWidths(bytes: Uint8Array): PageWidths | null {
  try {
    const files = unzipSync(bytes, { filter: (file) => file.name === 'word/document.xml' })
    const xml = files['word/document.xml']
    if (!xml) return null
    const widths = [...strFromU8(xml).matchAll(PAGE_SIZE)].map((m) => Number(m[1]) / TWIPS_PER_PX)
    if (widths.length === 0) return null
    return { first: widths[0], widest: Math.max(...widths) }
  } catch {
    return null
  }
}

/**
 * The editor's page-width fit only looks at the first page, so a later landscape section ran off the screen.
 * Same room, wider page: scale the fitted zoom down by the width ratio.
 */
export function fitZoomForWidest({ fitZoom, first, widest }: { fitZoom: number } & PageWidths): number {
  return widest > first ? (fitZoom * first) / widest : fitZoom
}
