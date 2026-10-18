export interface ZoomLimits {
  min: number
  max: number
}

const BUTTON_STEP = 1.25
const MAX_SCALE = 4
const MIN_SCALE = 0.1
/** Content that already fits can still shrink to half size. */
const FITTING_MIN = 0.5

export const clampScale = (scale: number, { min, max }: ZoomLimits): number => Math.min(max, Math.max(min, scale))

export const stepScale = (scale: number, direction: 1 | -1, limits: ZoomLimits): number =>
  clampScale(direction > 0 ? scale * BUTTON_STEP : scale / BUTTON_STEP, limits)

/**
 * New scroll offset that keeps the content point under the focus (fingers or screen centre) in place.
 * [focusInContent] is that point's distance from the content start at the old scale.
 */
export function scrollAfterZoom({ scroll, focusInContent, ratio }: { scroll: number; focusInContent: number; ratio: number }) {
  return Math.max(0, scroll + focusInContent * (ratio - 1))
}

/** [fit] shows the full content width; zooming out may go that far (or to half size), never below 10%. */
export function zoomLimits({ viewport, natural }: { viewport: number; natural: number }): ZoomLimits & { fit: number } {
  const fit = natural > 0 ? viewport / natural : 1
  return { fit, min: Math.max(MIN_SCALE, Math.min(FITTING_MIN, fit)), max: MAX_SCALE }
}
