// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseOdp } from './parseOdp'

// happy-dom rewrites import.meta.url, so resolve from the web/ working directory vitest runs in.
const sample = new Uint8Array(readFileSync(resolve(process.cwd(), '../samples/sunum-office.odp')))

describe('parseOdp', () => {
  it('returns one entry per slide with its title', () => {
    const slides = parseOdp(sample)
    expect(slides.map((s) => s.title)).toEqual(['DocsApp Sunum Testi', 'Gündem', 'Bölgelere göre satış', 'Tablo'])
  })

  it('collects body text, including Turkish characters', () => {
    const [title, agenda] = parseOdp(sample)
    expect(title.lines.join(' ')).toContain('çğışöü')
    expect(agenda.lines).toEqual(['Satış sonuçları', 'Müşteri geri bildirimleri', 'Sonraki çeyrek hedefleri'])
  })

  it('keeps pictures as data URLs and table cells as rows', () => {
    const slides = parseOdp(sample)
    expect(slides[2].images).toHaveLength(1)
    expect(slides[2].images[0]).toMatch(/^data:image\/png;base64,/)
    expect(slides[3].tables[0][1]).toEqual(['Marmara', '4.820.000', '5.250.000'])
  })

  it('throws on bytes that are not an ODP package', () => {
    expect(() => parseOdp(new Uint8Array([1, 2, 3]))).toThrow()
  })
})
