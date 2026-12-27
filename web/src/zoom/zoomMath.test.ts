import { describe, expect, it } from 'vitest'
import { clampScale, scrollAfterZoom, stepScale, zoomLimits, scaleAfterResize } from './zoomMath'

describe('clampScale', () => {
  it('keeps the scale inside the limits', () => {
    expect(clampScale(5, { min: 0.2, max: 3 })).toBe(3)
    expect(clampScale(0.05, { min: 0.2, max: 3 })).toBe(0.2)
    expect(clampScale(1.5, { min: 0.2, max: 3 })).toBe(1.5)
  })
})

describe('stepScale', () => {
  it('zooms by 25% per button press', () => {
    expect(stepScale(1, 1, { min: 0.2, max: 3 })).toBeCloseTo(1.25)
    expect(stepScale(1, -1, { min: 0.2, max: 3 })).toBeCloseTo(0.8)
  })

  it('snaps to the limit instead of overshooting', () => {
    expect(stepScale(2.9, 1, { min: 0.2, max: 3 })).toBe(3)
  })
})

describe('scrollAfterZoom', () => {
  it('keeps the point under the fingers in place', () => {
    // A point 100px into the content at 1x sits 200px in at 2x: scroll 100px further.
    expect(scrollAfterZoom({ scroll: 50, focusInContent: 100, ratio: 2 })).toBe(150)
  })

  it('never scrolls before the start', () => {
    expect(scrollAfterZoom({ scroll: 0, focusInContent: 10, ratio: 0.5 })).toBe(0)
  })
})

describe('zoomLimits', () => {
  it('lets a wide table zoom out until all of it fits', () => {
    const limits = zoomLimits({ viewport: 400, natural: 2000 })
    expect(limits.fit).toBeCloseTo(0.2)
    expect(limits.min).toBeCloseTo(0.2)
  })

  it('still allows zooming out to half size when content already fits', () => {
    expect(zoomLimits({ viewport: 400, natural: 300 }).min).toBe(0.5)
  })

  it('never goes below 10%', () => {
    expect(zoomLimits({ viewport: 400, natural: 100000 }).min).toBe(0.1)
  })
})

describe('scaleAfterResize', () => {
  it('keeps enlarged text the same size when the screen turns', () => {
    expect(scaleAfterResize(3, 400, 900)).toBeCloseTo(4 / 3)
    expect(scaleAfterResize(4 / 3, 900, 400)).toBeCloseTo(3)
  })

  it('never drops below the full page width', () => {
    expect(scaleAfterResize(1.5, 400, 900)).toBe(1)
  })

  it('leaves fitted pages fitted', () => {
    expect(scaleAfterResize(1, 900, 400)).toBe(1)
  })
})
