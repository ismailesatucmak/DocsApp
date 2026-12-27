import { describe, expect, it } from 'vitest'
import { printableRows } from './sheet/useSheetReader'
import { printableBlocks } from './text/useTextReader'

const block = (length: number) => ({ text: 'x'.repeat(length), lines: 1, longest: length })

describe('print limits', () => {
  it('prints fewer rows of wide tables', () => {
    expect(printableRows(2)).toBe(1500)
    expect(printableRows(10)).toBe(750)
    expect(printableRows(500)).toBe(50)
  })

  it('cuts long texts but always keeps the first block', () => {
    expect(printableBlocks([block(100), block(100)])).toHaveLength(2)
    expect(printableBlocks([block(200_000), block(200_000)])).toHaveLength(1)
    expect(printableBlocks([block(400_000)])).toHaveLength(1)
  })
})
