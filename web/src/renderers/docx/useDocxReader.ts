import { useEffect, type RefObject } from 'react'
import { useDocxEditor } from '@docx-editor.dev/react'
import { createListFinder } from '../../reader/find'
import { registerReader } from '../../reader/readerApi'
import { turkishVariants } from './turkishVariants'

type Editor = NonNullable<ReturnType<typeof useDocxEditor>>
type TextMatch = Parameters<Editor['selectMatch']>[0]

const HIGHLIGHT = 'docsapp-find'
const COLORS = { color: 'rgb(255 200 0 / 0.42)', activeColor: 'rgb(255 120 0 / 0.55)' }

const PAGE = '.docx-page'
const A4_PX = { short: 794, long: 1123 }
const SCROLLER = '.docx-editor'
/** More would exhaust the phone's memory in the print preview. */
const MAX_PRINT_PAGES = 200
const MAX_PRINT_WAIT_MS = 20_000

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

/** Resolves when the number of drawn pages and their content stop changing. */
async function whenPagesSettle(root: HTMLElement): Promise<void> {
  const until = performance.now() + MAX_PRINT_WAIT_MS
  let last = -1
  for (let same = 0; same < 20 && performance.now() < until; ) {
    await nextFrame()
    const now = root.querySelectorAll(`${PAGE} *`).length
    same = now === last ? same + 1 : 0
    last = now
  }
}

/** Search, table of contents, page jumps and printing through the editor, which knows the pages that aren't drawn. */
export function useDocxReader(ready: boolean, rootRef: RefObject<HTMLElement | null>) {
  const editor = useDocxEditor()

  useEffect(() => {
    const root = rootRef.current
    const scroller = root?.querySelector<HTMLElement>(SCROLLER)
    if (!ready || !editor || !root || !scroller) return
    const finder = createListFinder<TextMatch>({
      search(query) {
        const seen = new Map<string, TextMatch>()
        const found = editor.findMatches(turkishVariants(query)) as readonly (readonly TextMatch[])[]
        for (const match of found.flat()) seen.set(`${match.blockId}:${match.start}`, match)
        // The text first, then headers, footers and notes.
        const story = (match: TextMatch) => (match.scope ? 1 : 0)
        return [...seen.values()].sort((a, b) => story(a) - story(b) || a.paragraphIndex - b.paragraphIndex || a.start - b.start)
      },
      reveal(matches, index) {
        editor.setHighlights(HIGHLIGHT, matches, { ...COLORS, activeIndex: index })
        editor.selectMatch(matches[index])
      },
      clear: () => editor.clearHighlights(HIGHLIGHT),
    })
    const outline = editor.getOutline().map(({ text, level, blockId }) => ({
      title: text.trim(),
      level,
      open: () => void editor.scrollToBlock(blockId),
    }))
    const top = Math.min(...outline.map((item) => item.level))
    const print = {
      // The editor draws the pages its scroller shows, so a scroller as tall as the document draws all of them.
      async prepare() {
        if (editor.getTotalPages() > MAX_PRINT_PAGES) throw new Error('too many pages to print')
        const page = root.querySelector(PAGE)?.getBoundingClientRect()
        root.style.height = `${scroller.scrollHeight + 200}px`
        root.classList.add('is-printing')
        await whenPagesSettle(root)
        const landscape = !!page && page.width > page.height
        // A hair smaller than the paper, so rounding never spills a page onto the next sheet.
        const zoom = page ? ((landscape ? A4_PX.long : A4_PX.short) / page.width) * 0.995 : 1
        document.documentElement.style.setProperty('--print-zoom', String(zoom))
        return { landscape }
      },
      finish: () => {
        root.style.height = ''
        root.classList.remove('is-printing')
      },
    }
    return registerReader({
      finder,
      print,
      pages: { count: editor.getTotalPages(), goTo: (page) => void editor.scrollToPage(page) },
      outline: outline.filter((item) => item.title).map((item) => ({ ...item, level: item.level - top })),
    })
  }, [ready, editor, rootRef])
}
