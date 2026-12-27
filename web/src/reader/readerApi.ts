import { postEvent } from '../editing/bridge'
import type { Finder } from './find'

export interface OutlineItem {
  title: string
  /** 0 for a chapter, 1 for a section inside it, and so on. */
  level: number
  /** Jumps there. */
  open: () => void
}

/** What an open document offers to the host's menus. Renderers register the parts they support. */
export interface ReaderFeatures {
  finder?: Finder
  /** Numbered pages the user can jump to. */
  pages?: { count: number; goTo: (page: number) => void }
  outline?: readonly OutlineItem[]
  /** Puts the whole document in the page for printing; resolves once it is there. */
  print?: { prepare: () => Promise<{ landscape: boolean }>; finish: () => void }
}

declare global {
  interface Window {
    /** Called by ViewerController.kt. */
    __docsappReader?: {
      find(query: string): void
      findStep(direction: 1 | -1): void
      clearFind(): void
      goToPage(page: number): void
      openOutline(index: number): void
      preparePrint(): void
      finishPrint(): void
      goToStart(): void
    }
  }
}

let features: ReaderFeatures = {}
let queued = false

function announce() {
  if (queued) return
  queued = true
  queueMicrotask(() => {
    queued = false
    postEvent({
      type: 'features',
      find: !!features.finder,
      print: !!features.print,
      pages: features.pages?.count ?? 0,
      outline: (features.outline ?? []).map(({ title, level }) => ({ title, level })),
    })
  })
}

/** The colours to return to after printing; paper is always light. */
let screen: { theme?: string; night?: string } | null = null

const startPaper = () => {
  const { dataset } = document.documentElement
  screen ??= { theme: dataset.theme, night: dataset.night }
  dataset.theme = 'light'
  delete dataset.night
}
const endPaper = () => {
  const { dataset } = document.documentElement
  if (screen?.theme) dataset.theme = screen.theme
  if (screen?.night) dataset.night = screen.night
  screen = null
  features.print?.finish()
}

let restart: (() => void) | null = null
/** Set by the reading position when it resumed somewhere other than the beginning. */
export const onGoToStart = (action: (() => void) | null) => {
  restart = action
}

/** Adds [part] to what the document offers; returns the cleanup. */
export function registerReader(part: ReaderFeatures): () => void {
  features = { ...features, ...part }
  window.__docsappReader ??= {
    find: (query) => features.finder?.find(query),
    findStep: (direction) => features.finder?.step(direction),
    clearFind: () => features.finder?.clear(),
    goToPage: (page) => features.pages?.goTo(page),
    openOutline: (index) => features.outline?.[index]?.open(),
    preparePrint: () => {
      const print = features.print
      if (!print) return
      startPaper()
      print
        .prepare()
        .then(({ landscape }) => postEvent({ type: 'printReady', landscape }))
        .catch((error: unknown) => {
          console.error('print failed', error)
          endPaper()
          postEvent({ type: 'printFailed' })
        })
    },
    finishPrint: endPaper,
    goToStart: () => restart?.(),
  }
  announce()
  return () => {
    const rest = { ...features }
    for (const key of Object.keys(part) as (keyof ReaderFeatures)[]) if (rest[key] === part[key]) delete rest[key]
    features = rest
    announce()
  }
}
