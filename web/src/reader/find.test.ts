import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFinder, type FindSource, type Match } from './find'
import { searchPattern } from './searchPattern'

const matches = (query: string, text: string) => [...text.matchAll(searchPattern(query)!)].map((m) => m[0])

describe('searchPattern', () => {
  it('ignores case and accents, including the Turkish i', () => {
    expect(matches('sinif', 'SINIF Sınıf sınıf SİNİF')).toEqual(['SINIF', 'Sınıf', 'sınıf', 'SİNİF'])
    expect(matches('ÇÖZÜM', 'çözüm cozum')).toEqual(['çözüm', 'cozum'])
    expect(matches('soz', 's\u00f6z so\u0308z')).toEqual(['s\u00f6z', 'so\u0308z'])
  })

  it('treats pattern characters as text and any space as a space', () => {
    expect(matches('a.b (1)', 'a.b\n(1) axb (1)')).toEqual(['a.b\n(1)'])
    expect(matches('[x]-\\', '[x]-\\')).toEqual(['[x]-\\'])
  })

  it('is null for an empty query', () => expect(searchPattern('  ')).toBeNull())
})

describe('createFinder', () => {
  let events: { type: string; active: number; total: number; busy: boolean }[]
  beforeEach(() => {
    events = []
    vi.stubGlobal('window', { docsappBridge: { postMessage: (m: string) => events.push(JSON.parse(m)) } })
  })
  afterEach(() => vi.unstubAllGlobals())

  const source = (units: string[], current: number, shown: Match[]): FindSource => ({
    unitCount: () => units.length,
    currentUnit: () => current,
    textOf: (i) => Promise.resolve(units[i]),
    reveal: (m) => shown.push(m),
    clear: () => {},
  })
  const done = () => vi.waitFor(() => expect(events.at(-1)?.busy).toBe(false))

  it('starts at the current page but numbers hits from the beginning', async () => {
    const shown: Match[] = []
    const finder = createFinder(source(['a a', 'x', 'a', 'a'], 2, shown))
    finder.find('a')
    await done()
    expect(shown[0]).toEqual({ unit: 2, start: 0, end: 1 })
    expect(events.at(-1)).toMatchObject({ active: 3, total: 4 })
    finder.step(1)
    finder.step(1)
    expect(shown.at(-1)).toEqual({ unit: 0, start: 0, end: 1 })
    finder.step(-1)
    expect(shown.at(-1)?.unit).toBe(3)
  })

  it('wraps around when nothing follows the current page', async () => {
    const shown: Match[] = []
    createFinder(source(['a a', 'x'], 1, shown)).find('a')
    await done()
    expect(events.at(-1)).toMatchObject({ active: 1, total: 2 })
    expect(shown).toEqual([{ unit: 0, start: 0, end: 1 }])
  })

  it('reports nothing found', async () => {
    createFinder(source(['x'], 0, [])).find('a')
    await done()
    expect(events.at(-1)).toMatchObject({ active: 0, total: 0 })
  })
})
