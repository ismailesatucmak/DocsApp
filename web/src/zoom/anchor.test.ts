import { describe, expect, it } from 'vitest'
import { blockIndexAt } from './anchor'

const pages = [{ bottom: -20 }, { bottom: 300 }, { bottom: 620 }]

describe('blockIndexAt', () => {
  it('finds the page crossing the reading line', () => {
    expect(blockIndexAt(pages, 100)).toBe(1)
  })

  it('picks the next page when the line falls in a gap', () => {
    expect(blockIndexAt(pages, 305)).toBe(2)
  })

  it('stays on the last page past the end', () => {
    expect(blockIndexAt(pages, 900)).toBe(2)
  })
})
