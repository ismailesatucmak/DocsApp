import { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { StatusView } from '../components/StatusView'
import { documentSize } from '../documentSource'
import { mark } from '../timing'
import { usePinchZoom } from '../zoom/usePinchZoom'
import { canvasScale, type PageSize } from './pdf/canvasScale'
import { DiskRange, RANGE_CHUNK_BYTES } from './pdf/diskRange'
import type { RendererProps } from './types'
import './pdf.css'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Copied into the bundle by scripts/copy-pdfjs-assets.mjs so CJK text, base-14 fonts and JPEG2000 work offline.
const assetUrl = (path: string) => new URL(`pdfjs/${path}`, document.baseURI).href
const PAGE_GAP_PX = 12
const SIDE_PADDING_PX = 12
const PRERENDER_MARGIN = '150% 0px'

const pageWidth = () => Math.max(200, window.innerWidth - SIDE_PADDING_PX * 2)

/**
 * Pages far from the viewport use the first page's size as a placeholder; the real size is read only when the
 * page comes near the screen, so a 300-page PDF does not issue 300 worker requests up front. Pages that leave
 * the screen give their canvas back: a phone runs out of memory after a few dozen full-resolution pages.
 */
function PdfPage({ pdf, index, width, scale, placeholder, onRendered }: {
  pdf: PDFDocumentProxy
  index: number
  width: number
  /** Current zoom; the canvas is redrawn at this resolution so enlarged text stays sharp. */
  scale: number
  placeholder: PageSize
  onRendered: (index: number) => void
}) {
  const holderRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<PageSize | null>(null)
  const [near, setNear] = useState(index < 2)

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
    if (!near) holderRef.current?.replaceChildren()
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
      if (!cancelled) holderRef.current?.replaceChildren(canvas)
    }
    draw()
      .catch((error: unknown) => {
        if (!cancelled) console.error(`pdf page ${index + 1} failed`, error)
      })
      // A damaged first page must not keep the loading screen up.
      .finally(() => !cancelled && onRendered(index))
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
  return <div ref={holderRef} className="pdf__page" style={{ width, height }} data-page={index + 1} />
}

export default function PdfRenderer({ onReady }: RendererProps) {
  const [loaded, setLoaded] = useState<{ pdf: PDFDocumentProxy; placeholder: PageSize } | null>(null)
  const pdf = loaded?.pdf ?? null
  const [failed, setFailed] = useState(false)
  const [current, setCurrent] = useState(1)
  const [width, setWidth] = useState(pageWidth)
  const [scale, setScale] = useState(1)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const pagesRef = useRef<HTMLDivElement>(null)
  const readyRef = useRef(false)

  usePinchZoom({
    scrollerRef,
    stageRef,
    contentRef: pagesRef,
    layout: 'fill',
    layoutKey: pdf,
    blocks: '.pdf__page',
    onScale: setScale,
  })

  useEffect(() => {
    let cancelled = false
    let task: PDFDocumentLoadingTask | undefined
    const open = async () => {
      const size = await documentSize()
      if (cancelled) return
      task = pdfjs.getDocument({
        range: new DiskRange(size),
        rangeChunkSize: RANGE_CHUNK_BYTES,
        // Read only what the shown pages need; otherwise pdf.js pulls in the rest of the file in the background.
        disableAutoFetch: true,
        disableStream: true,
        cMapUrl: assetUrl('cmaps/'),
        cMapPacked: true,
        standardFontDataUrl: assetUrl('standard_fonts/'),
        wasmUrl: assetUrl('wasm/'),
      })
      const doc = await task.promise
      mark(`pdf loaded (${doc.numPages} pages)`)
      const first = (await doc.getPage(1)).getViewport({ scale: 1 })
      if (!cancelled) setLoaded({ pdf: doc, placeholder: { width: first.width, height: first.height } })
    }
    open().catch((error: unknown) => {
      // A destroyed (cancelled) task also rejects; only real failures should show the error state.
      if (cancelled) return
      console.error('pdf failed', error)
      setFailed(true)
    })
    return () => {
      cancelled = true
      void task?.destroy()
    }
  }, [])

  useEffect(() => {
    if (failed) onReady()
  }, [failed, onReady])

  useEffect(() => {
    const onResize = () => setWidth(pageWidth())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Page indicator follows whichever page crosses the vertical middle of the viewport.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || !pdf) return
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting)
        if (hit) setCurrent(Number((hit.target as HTMLElement).dataset.page))
      },
      { root: scroller, rootMargin: '-50% 0px -50% 0px' },
    )
    scroller.querySelectorAll('.pdf__page').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [pdf])

  // Stable identity: pages re-render their canvas when this changes, and the page indicator updates on scroll.
  const handleRendered = useCallback(
    (index: number) => {
      if (index === 0 && !readyRef.current) {
        readyRef.current = true
        mark('pdf first page painted')
        onReady()
      }
    },
    [onReady],
  )

  if (failed) {
    return <StatusView kind="error" title="PDF açılamadı" message="Dosya bozuk ya da parola korumalı olabilir." />
  }
  if (!loaded || !pdf) return null

  return (
    <div className="renderer pdf">
      <div className="pdf__scroller" ref={scrollerRef}>
        <div className="zoom-stage" ref={stageRef}>
          <div className="pdf__pages" ref={pagesRef} style={{ gap: PAGE_GAP_PX }}>
            {Array.from({ length: pdf.numPages }, (_, i) => (
              <PdfPage
                key={i}
                pdf={pdf}
                index={i}
                width={width}
                scale={scale}
                placeholder={loaded.placeholder}
                onRendered={handleRendered}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="pdf__indicator" aria-live="polite">
        {current} / {pdf.numPages}
      </div>
    </div>
  )
}
