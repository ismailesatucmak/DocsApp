export interface PageSize {
  width: number
  height: number
}

/** ~48 MB per page canvas; larger ones get dropped or crash the WebView on phones. */
export const MAX_CANVAS_PIXELS = 12_000_000

/** pdf.js viewport scale for a page shown [width] CSS px wide at [zoom], capped so the canvas fits in memory. */
export function canvasScale(page: PageSize, width: number, zoom: number, dpr = window.devicePixelRatio || 1): number {
  const wanted = (width / page.width) * zoom * dpr
  return Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (page.width * page.height)))
}
