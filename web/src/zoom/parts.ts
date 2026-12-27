/**
 * Chromium stops laying out at 2^25 device pixels: about 12.7 million CSS px on a phone. At 4x zoom that leaves
 * 3 million px of content per part.
 */
export const MAX_PART_PX = 3_000_000

/** Groups consecutive items into parts no taller than [limit]; returns the first item of each part. */
export function splitParts(heights: readonly number[], limit = MAX_PART_PX): number[] {
  const starts = heights.length ? [0] : []
  let height = 0
  heights.forEach((h, i) => {
    if (height > 0 && height + h > limit) {
      starts.push(i)
      height = 0
    }
    height += h
  })
  return starts
}

/** The part holding [item], given the parts' first items. */
export function partOf(starts: readonly number[], item: number): number {
  let part = 0
  while (part + 1 < starts.length && starts[part + 1] <= item) part++
  return part
}
