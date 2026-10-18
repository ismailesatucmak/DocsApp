/** A4 at 96 dpi, and the side margins of .flow__sheet (76px ≈ 2 cm each). */
const A4_SHORT = 794
const A4_LONG = 1123
export const SIDE_MARGINS = 152

export interface PageSize {
  width: number
  minHeight: number
}

/**
 * The converters don't report the document's page size, so it is chosen from the content: portrait A4 when
 * everything fits, landscape A4 for wider content (landscape documents with wide tables), else wider still.
 */
export function pageFor(contentWidth: number): PageSize {
  if (contentWidth <= A4_SHORT - SIDE_MARGINS) return { width: A4_SHORT, minHeight: A4_LONG }
  if (contentWidth <= A4_LONG - SIDE_MARGINS) return { width: A4_LONG, minHeight: A4_SHORT }
  return { width: Math.ceil(contentWidth) + SIDE_MARGINS, minHeight: A4_SHORT }
}
