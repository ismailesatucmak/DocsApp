import { describe, expect, it } from 'vitest'
import { splitBlocks } from './textBlocks'

describe('splitBlocks', () => {
  it('keeps every character and cuts only after line ends', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `Satır ${i}`).join('\n')
    const blocks = splitBlocks(text)
    expect(blocks.length).toBeGreaterThan(1)
    expect(blocks.map((b) => b.text).join('')).toBe(text)
    blocks.slice(0, -1).forEach((b) => expect(b.text.endsWith('\n')).toBe(true))
  })

  it('cuts one endless line without splitting an emoji', () => {
    const text = 'a' + '😀'.repeat(100_000)
    const blocks = splitBlocks(text)
    expect(blocks.map((b) => b.text).join('')).toBe(text)
    blocks.forEach((b) => expect(b.text).not.toMatch(/[\ud800-\udbff]$/))
  })

  it('counts lines and the longest line', () => {
    expect(splitBlocks('ab\nabcd\n')).toEqual([{ text: 'ab\nabcd\n', lines: 2, longest: 4 }])
  })

  it('returns nothing for an empty file', () => {
    expect(splitBlocks('')).toEqual([])
  })
})
