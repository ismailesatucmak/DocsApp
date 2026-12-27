import { memo, useEffect, useRef, useState } from 'react'
import { TextLayer, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import { canvasScale, type PageSize } from './canvasScale'
import { pageLinks, type PageLink } from './pageLinks'

const PRERENDER_MARGIN = '150% 0px'

interface PdfPageProps {
  pdf: PDFDocumentProxy
  index: number
  width: number
  /** Current zoom; the canvas is redrawn at this resolution so enlarged text stays sharp. */
  scale: number
  placeholder: PageSize
  onRendered: () => void
  onDestination: (destination: unknown) => void
}

/** Invisible text on top of the drawing, so it can be selected, copied and searched, plus the page's links. */
function PageOverlay({ pdf, index, onDestination }: Pick<PdfPageProps, 'pdf' | 'index' | 'onDestination'>) {
  const textRef = useRef<HTMLDivElement>(null)
  const [links, setLinks] = useState<PageLink[]>([])

  useEffect(() => {
    let layer: TextLayer | undefined
    let cancelled = false
    const draw = async () => {
      const page = await pdf.getPage(index + 1)
      const [content, found] = await Promise.all([page.getTextContent(), pageLinks(page)])
      const container = textRef.current
      if (cancelled || !container) return
      setLinks(found)
      container.replaceChildren()
      layer = new TextLayer({ textContentSource: content, container, viewport: page.getViewport({ scale: 1 }) })
      await layer.render()
    }
    draw().catch((error: unknown) => {
      if (!cancelled) console.error(`pdf text of page ${index + 1} failed`, error)
    })
    return () => {
      cancelled = true
      layer?.cancel()
    }
  }, [pdf, index])

  return (
    <>
      <div ref={textRef} className="textLayer" data-text-page={index} />
      {links.map((link, i) => (
        <a
          key={i}
          className="pdf__link"
          href={link.url ?? '#'}
          aria-label={link.url ?? 'Belgede ilgili yere git'}
          style={{ left: `${link.left}%`, top: `${link.top}%`, width: `${link.width}%`, height: `${link.height}%` }}
          onClick={(e) => {
            // Web addresses go to the host (DocumentWebView.kt), which opens them in the browser.
            if (link.url) return
            e.preventDefault()
            onDestination(link.destination)
          }}
        />
      ))}
    </>
  )
}

/**
 * Pages far from the viewport use the first page's size as a placeholder; the real size is read only when the
 * page comes near the screen, so a 300-page PDF does not issue 300 worker requests up front. Pages that leave
 * the screen give their canvas back: a phone runs out of memory after a few dozen full-resolution pages.
 */
export const PdfPage = memo(function PdfPage({ pdf, index, width, scale, placeholder, onRendered, onDestination }: PdfPageProps) {
  const holderRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<PageSize | null>(null)
  const [near, setNear] = useState(index < 2)
  const [drawn, setDrawn] = useState(false)

  useEffect(() => {
    const holder = holderRef.current
    if (!holder) return
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), {
      root: holder.closest('.pdf__scroller'),
      rootMargin: PRERENDER_MARGIN,
    })
    observer.observe(holder)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (near) return
    canvasRef.current?.replaceChildren()
    setDrawn(false)
  }, [near])

  useEffect(() => {
    if (!near) return
    let task: ReturnType<PDFPageProxy['render']> | undefined
    let page: PDFPageProxy | undefined
    let cancelled = false
    const draw = async () => {
      page = await pdf.getPage(index + 1)
      if (cancelled) return
      const natural = page.getViewport({ scale: 1 })
      setSize((known) => known ?? { width: natural.width, height: natural.height })
      const viewport = page.getViewport({ scale: canvasScale(natural, width, scale) })
      // Drawn off screen, then swapped in: the previous drawing stays visible while zooming or rotating.
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      canvas.setAttribute('role', 'img')
      canvas.setAttribute('aria-label', `Sayfa ${index + 1}`)
      task = page.render({ canvas, viewport })
      await task.promise
      if (cancelled) return
      canvasRef.current?.replaceChildren(canvas)
      setDrawn(true)
    }
    draw()
      .catch((error: unknown) => {
        if (!cancelled) console.error(`pdf page ${index + 1} failed`, error)
      })
      // A damaged first page must not keep the loading screen up.
      .finally(() => !cancelled && onRendered())
    return () => {
      cancelled = true
      task?.cancel()
      // Decoded pictures of a page can be larger than the file; keep them only while it is near the screen.
      if (page && !task) page.cleanup()
      else void task?.promise.catch(() => {}).then(() => page?.cleanup())
    }
  }, [pdf, index, near, width, scale, onRendered])

  const shown = size ?? placeholder
  const height = Math.round((width * shown.height) / shown.width)
  return (
    <div
      ref={holderRef}
      className="pdf__page"
      style={{ width, height, '--total-scale-factor': width / shown.width } as React.CSSProperties}
      data-page={index + 1}
    >
      <div ref={canvasRef} className="pdf__canvas" />
      {near && drawn && <PageOverlay pdf={pdf} index={index} onDestination={onDestination} />}
    </div>
  )
})
