import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'

/** A tappable area, in percent of the page. Either a web address or a place in this document. */
export interface PageLink {
  left: number
  top: number
  width: number
  height: number
  url?: string
  destination?: unknown
}

export async function pageLinks(page: PDFPageProxy): Promise<PageLink[]> {
  const view = page.getViewport({ scale: 1 })
  const annotations = (await page.getAnnotations()) as { subtype: string; rect: number[]; url?: string; dest?: unknown }[]
  return annotations
    .filter((a) => a.subtype === 'Link' && (a.url || a.dest))
    .map((a) => {
      const [x1, y1] = view.convertToViewportPoint(a.rect[0], a.rect[1])
      const [x2, y2] = view.convertToViewportPoint(a.rect[2], a.rect[3])
      return {
        left: (Math.min(x1, x2) / view.width) * 100,
        top: (Math.min(y1, y2) / view.height) * 100,
        width: (Math.abs(x2 - x1) / view.width) * 100,
        height: (Math.abs(y2 - y1) / view.height) * 100,
        url: a.url,
        destination: a.dest,
      }
    })
}

/** Page (0-based) and distance from its top as a fraction, for a PDF destination; null when it points nowhere. */
export async function resolveDestination(pdf: PDFDocumentProxy, destination: unknown): Promise<{ page: number; fraction: number } | null> {
  const target = typeof destination === 'string' ? await pdf.getDestination(destination) : destination
  if (!Array.isArray(target) || target.length === 0) return null
  const [ref, kind, ...args] = target as [unknown, { name?: string } | undefined, ...(number | null)[]]
  const page = typeof ref === 'number' ? ref : await pdf.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0])
  if (page < 0 || page >= pdf.numPages) return null
  const y = kind?.name === 'XYZ' ? args[1] : kind?.name === 'FitH' || kind?.name === 'FitBH' ? args[0] : null
  if (typeof y !== 'number') return { page, fraction: 0 }
  const view = (await pdf.getPage(page + 1)).getViewport({ scale: 1 })
  const [, top] = view.convertToViewportPoint(0, y)
  return { page, fraction: Math.min(1, Math.max(0, top / view.height)) }
}

export interface OutlineEntry {
  title: string
  level: number
  destination: unknown
}

const MAX_OUTLINE_ITEMS = 5000

/** The PDF's table of contents as a flat list. */
export async function outlineOf(pdf: PDFDocumentProxy): Promise<OutlineEntry[]> {
  const entries: OutlineEntry[] = []
  const walk = (items: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>, level: number) => {
    for (const item of items ?? []) {
      if (entries.length >= MAX_OUTLINE_ITEMS) return
      entries.push({ title: item.title.trim() || '…', level, destination: item.dest })
      walk(item.items, level + 1)
    }
  }
  walk(await pdf.getOutline(), 0)
  return entries
}
