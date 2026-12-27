import { describe, expect, it } from 'vitest'
import { canvasScale, MAX_CANVAS_PIXELS } from './canvasScale'

const a4 = { width: 595, height: 842 }

describe('canvasScale', () => {
  it('matches the screen pixels of the shown page', () => {
    expect(canvasScale(a4, 595, 1, 2)).toBeCloseTo(2)
    expect(canvasScale(a4, 595, 1.5, 2)).toBeCloseTo(3)
  })

  it('never exceeds the pixel budget when zoomed in', () => {
    const scale = canvasScale(a4, 800, 4, 3)
    expect(a4.width * scale * a4.height * scale).toBeLessThanOrEqual(MAX_CANVAS_PIXELS + 1)
  })
})
