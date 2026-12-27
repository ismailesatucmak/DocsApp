import { describe, expect, it } from 'vitest'
import { turkishVariants } from './turkishVariants'

describe('turkishVariants', () => {
  it('covers Turkish spellings of a plainly typed word', () => {
    expect(turkishVariants('sinif')).toContain('sınıf')
    expect(turkishVariants('Çözüm')).toEqual(expect.arrayContaining(['cozum', 'çözüm']))
    expect(turkishVariants('ISI')).toContain('ısı')
  })

  it('stays small for long queries', () => {
    expect(turkishVariants('işçisi olmuş gibi konuşulursa').length).toBeLessThanOrEqual(3)
  })
})
