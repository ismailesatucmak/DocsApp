import { describe, expect, it } from 'vitest'
import { chunkAt, chunkOffsets, chunkRows, DEFAULT_ROW_PX } from './rowWindow'

describe('chunkRows', () => {
  it('covers every row exactly once', () => {
    const chunks = chunkRows(1234, 12)
    expect(chunks[0].start).toBe(0)
    expect(chunks.at(-1)!.end).toBe(1234)
    chunks.slice(1).forEach((chunk, i) => expect(chunk.start).toBe(chunks[i].end))
  })

  it('never cuts through a merged cell, also when merges overlap a chunk edge in a row', () => {
    const spans: [number, number][] = [[95, 104], [45, 55], [55, 60]]
    const chunks = chunkRows(300, 5, spans)
    for (const [first, last] of spans) {
      const chunk = chunks.find((c) => c.start <= first && first < c.end)!
      expect(chunk.end).toBeGreaterThan(last)
    }
  })

  it('uses smaller chunks for wide sheets', () => {
    expect(chunkRows(100, 500)[0].end).toBe(10)
  })

  it('sums row heights', () => {
    expect(chunkRows(3, 1, [], (r) => (r === 1 ? 0 : 40))[0].height).toBe(80)
  })
})

describe('chunk lookup', () => {
  const chunks = chunkRows(200, 1)
  it('finds the chunk at a height and clamps past both ends', () => {
    const offsets = chunkOffsets(chunks, new Map())
    expect(chunkAt(offsets, -10)).toBe(0)
    expect(chunkAt(offsets, 50 * DEFAULT_ROW_PX)).toBe(1)
    expect(chunkAt(offsets, 50 * DEFAULT_ROW_PX - 1)).toBe(0)
    expect(chunkAt(offsets, 1e9)).toBe(chunks.length - 1)
  })

  it('prefers measured heights', () => {
    expect(chunkOffsets(chunks, new Map([[0, 5000]]))[1]).toBe(5000)
  })
})
