import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { StatusView } from '../../components/StatusView'
import { DocumentLoadError } from '../../documentSource'
import { limitForPrint } from '../../reader/limitForPrint'
import { registerReader, type OutlineItem } from '../../reader/readerApi'
import { blockPosition, useReadingPosition } from '../../reader/useReadingPosition'
import { mark } from '../../timing'
import { usePinchZoom } from '../../zoom/usePinchZoom'
import './article.css'

interface Built {
  outline?: OutlineItem[]
  /** Loads the pictures that will be printed. */
  beforePrint?: () => Promise<void>
  dispose?: () => void
}

interface ArticleDocumentProps {
  /** Fills the body with already-sanitized content; may return its own table of contents and a cleanup. */
  build: (body: HTMLDivElement) => Promise<Built | void>
  onReady: () => void
  /** `book`: serif reading text. `page`: a web page with its own colours, shown on white. */
  look?: 'note' | 'book' | 'page'
  errorTitle: string
}

const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, tr, img, svg, figure, hr, dt, dd'
const position = blockPosition('[data-block]')
const OUTSIDE_LINK = /^(https?|mailto|tel):/i

function headingsOf(body: HTMLElement): OutlineItem[] {
  const headings = [...body.querySelectorAll<HTMLElement>('h1, h2, h3, h4')].filter((el) => el.textContent?.trim())
  const top = Math.min(...headings.map((el) => Number(el.tagName[1])))
  return headings.map((el) => ({
    title: el.textContent!.trim(),
    level: Number(el.tagName[1]) - top,
    open: () => el.scrollIntoView({ block: 'start' }),
  }))
}

/** Links stay in the document or go to another app; a relative path leads nowhere here. */
function followLink(event: MouseEvent<HTMLDivElement>) {
  const href = (event.target as Element).closest('a')?.getAttribute('href')
  if (href == null || OUTSIDE_LINK.test(href)) return
  event.preventDefault()
  if (!href.startsWith('#')) return
  let id = href.slice(1)
  try {
    id = decodeURIComponent(id)
  } catch {
    // Used as written.
  }
  document.getElementById(id)?.scrollIntoView({ block: 'start' })
}

/** Text that wraps to the screen, for formats without pages: Markdown, web pages and books. */
export function ArticleDocument({ build, onReady, look = 'note', errorTitle }: ArticleDocumentProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [outline, setOutline] = useState<OutlineItem[] | null>(null)
  const built = outline !== null

  usePinchZoom({ scrollerRef, stageRef, contentRef: bodyRef, layout: 'wrap', layoutKey: built })
  useReadingPosition(scrollerRef, built, position)
  const beforePrintRef = useRef<Built['beforePrint']>(undefined)
  useEffect(() => {
    if (!outline) return
    let undoLimit = () => {}
    const prepare = async () => {
      if (bodyRef.current) undoLimit = limitForPrint(bodyRef.current)
      await beforePrintRef.current?.()
      return { landscape: false }
    }
    return registerReader({ outline, print: { prepare, finish: () => undoLimit() } })
  }, [outline])

  useEffect(() => {
    const body = bodyRef.current
    if (!body) return
    let cancelled = false
    let dispose: (() => void) | undefined
    build(body)
      .then((result) => {
        dispose = result?.dispose
        beforePrintRef.current = result?.beforePrint
        if (cancelled) return dispose?.()
        for (const el of body.querySelectorAll<HTMLElement>(BLOCKS)) el.dataset.block = ''
        setOutline(result?.outline?.length ? result.outline : headingsOf(body))
        mark('article rendered')
        requestAnimationFrame(() => onReady())
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        console.error('article failed', cause)
        setError(cause instanceof DocumentLoadError ? cause.message : 'Dosya bozuk olabilir ya da bu belgede desteklenmeyen öğeler var.')
        onReady()
      })
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [build, onReady])

  if (error) return <StatusView kind="error" title={errorTitle} message={error} />
  return (
    <div className={`renderer article article--${look}`}>
      <div className="article__scroller" ref={scrollerRef}>
        <div className="article__stage" ref={stageRef}>
          <div ref={bodyRef} className="article__body" onClick={followLink} />
        </div>
      </div>
    </div>
  )
}
