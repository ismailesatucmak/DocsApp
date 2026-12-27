import { postEvent } from '../editing/bridge'
import { searchPattern } from './searchPattern'

/** A hit: [unit] is a page, table row or text block; the offsets are in that unit's text. */
export interface Match {
  unit: number
  start: number
  end: number
}

export interface FindSource {
  unitCount(): number
  /** The unit being read; the search starts there and wraps around. */
  currentUnit(): number
  textOf(unit: number): string | Promise<string>
  /** Scrolls to [active] and marks everything matching [pattern] on the way. */
  reveal(active: Match, pattern: RegExp): void
  clear(): void
}

export interface Finder {
  find(query: string): void
  step(direction: 1 | -1): void
  clear(): void
}

export const MAX_MATCHES = 10_000
/** The search yields to scrolling and typing this often. */
const SLICE_MS = 12
const PROGRESS_MS = 150

const yieldToPage = () => new Promise<void>((resolve) => setTimeout(resolve))

/** Searches the whole document, including the parts that aren't in the page, and reports progress to the host. */
export function createFinder(source: FindSource): Finder {
  let run = 0
  let pattern: RegExp | null = null
  // Hits before the starting unit are found last but belong first.
  let front: Match[] = []
  let back: Match[] = []
  let active = -1
  let busy = false

  const total = () => front.length + back.length
  const matchAt = (index: number) => (index < front.length ? front[index] : back[index - front.length])
  const post = () => postEvent({ type: 'find', active: active + 1, total: total(), busy, capped: total() >= MAX_MATCHES })
  const show = (index: number) => {
    active = index
    if (pattern) source.reveal(matchAt(index), pattern)
  }

  const reset = () => {
    run++
    pattern = null
    front = []
    back = []
    active = -1
    busy = false
    source.clear()
  }

  const add = (match: Match, wrapped: boolean) => {
    if (wrapped) {
      front.push(match)
      if (active >= front.length - 1) active++
    } else {
      back.push(match)
    }
    if (active === -1) show(0)
  }

  async function search(query: string) {
    reset()
    const id = run
    pattern = searchPattern(query)
    if (!pattern) return post()
    const matcher = pattern
    busy = true
    const count = source.unitCount()
    const from = Math.min(Math.max(0, source.currentUnit()), Math.max(0, count - 1))
    let sliceStart = performance.now()
    let posted = sliceStart
    for (let k = 0; k < count && total() < MAX_MATCHES; k++) {
      const unit = (from + k) % count
      const pending = source.textOf(unit)
      const text = typeof pending === 'string' ? pending : await pending
      if (id !== run) return
      for (const hit of text.matchAll(matcher)) {
        add({ unit, start: hit.index, end: hit.index + hit[0].length }, unit < from)
        if (total() >= MAX_MATCHES) break
      }
      const now = performance.now()
      if (now - posted > PROGRESS_MS) {
        posted = now
        post()
      }
      if (now - sliceStart > SLICE_MS) {
        await yieldToPage()
        if (id !== run) return
        sliceStart = performance.now()
      }
    }
    busy = false
    post()
  }

  return {
    find: (query) => void search(query),
    step(direction) {
      if (total() === 0) return
      show((active + direction + total()) % total())
      post()
    },
    clear() {
      reset()
      post()
    },
  }
}

/** For engines with their own search: all hits come at once. */
export function createListFinder<T>(engine: {
  search(query: string): readonly T[]
  reveal(hits: readonly T[], index: number): void
  clear(): void
}): Finder {
  let hits: readonly T[] = []
  let active = -1
  const post = () => postEvent({ type: 'find', active: active + 1, total: hits.length, busy: false, capped: false })
  const show = (index: number) => {
    active = index
    engine.reveal(hits, index)
  }
  return {
    find(query) {
      engine.clear()
      hits = query.trim() ? engine.search(query.trim()) : []
      active = -1
      if (hits.length) show(0)
      post()
    },
    step(direction) {
      if (!hits.length) return
      show((active + direction + hits.length) % hits.length)
      post()
    },
    clear() {
      hits = []
      active = -1
      engine.clear()
      post()
    },
  }
}
