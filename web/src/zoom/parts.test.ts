import { describe, expect, it } from 'vitest'
import { partOf, splitParts } from './parts'

describe('splitParts', () => {
  it('starts a new part before the limit is passed', () => {
    expect(splitParts([40, 40, 40, 40, 40], 100)).toEqual([0, 2, 4])
  })
  it('gives an oversized item its own part', () => {
    expect(splitParts([10, 500, 10], 100)).toEqual([0, 1, 2])
  })
  it('handles empty content', () => {
    expect(splitParts([])).toEqual([])
  })
})

describe('partOf', () => {
  it('finds the part of an item', () => {
    expect([0, 1, 2, 3, 4].map((i) => partOf([0, 2, 4], i))).toEqual([0, 0, 1, 1, 2])
  })
})
