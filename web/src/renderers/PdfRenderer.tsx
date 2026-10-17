import { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { StatusView } from '../components/StatusView'
import { mark } from '../timing'
import type { RendererProps } from './types'
import './pdf.css'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Copied into the bundle by scripts/copy-pdfjs-assets.mjs so CJK text, base-14 fonts and JPEG2000 work offline.
const assetUrl = (path: string) => new URL(`pdfjs/${path}`, document.baseURI).href
const PAGE_GAP_PX = 12
const SIDE_PADDING_PX = 12
const PRERENDER_MARGIN = '150% 0px'

interface PageSize {
  width: number
  height: number
}

/**
 * Pages far from the viewport use the first page's size as a placeholder; the real size is read only when the
 * page comes near the screen, so a 300-page PDF does not issue 300 worker requests up front.
 */
function PdfPage({ pdf, index, width, placeholder, onRendered }: {
  pdf: PDFDocumentProxy
  index: number
  width: number
  placeholder: PageSize
  onRendered: (index: number) => void
}) {
  const holderRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<PageSize | null>(null)
  const [visible, setVisible] = useState(index < 2)

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    pdf.getPage(index + 1).then((page) => {
      if (cancelled) return
      const viewport = page.getViewport({ scale: 1 })
      setSize({ width: viewport.width, height: viewport.height })
    })
    return () => {
      cancelled = true
    }
  }, [pdf, index, visible])

  useEffect(() => {
    const holder = holderRef.current
    if (!holder || visible) return
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setVisible(true),
      { rootMargin: PRERENDER_MARGIN },
    )
    observer.observe(holder)
    return () => observer.disconnect()
  }, [visible])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!visible || !size || !canvas) return
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined
    let cancelled = false
    pdf.getPage(index + 1).then((page) => {
      if (cancelled) return
      const scale = width / size.width
      const dpr = window.devicePixelRatio || 1
      const viewport = page.getViewport({ scale: scale * dpr })
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      task = page.render({ canvas, viewport })
      task.promise.then(() => !cancelled && onRendered(index)).catch(() => undefined)
    })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, index, visible, size, width, onRendered])

  const shown = size ?? placeholder
  const height = Math.round((width * shown.height) / shown.width)
  return (
    <div ref={holderRef} className="pdf__page" style={{ width, height }} data-page={index + 1}>
      {visible && <canvas ref={canvasRef} aria-label={`Sayfa ${index + 1}`} />}
    </div>
  )
}

export default function PdfRenderer({ bytes, onReady }: RendererProps) {
  const [loaded, setLoaded] = useState<{ pdf: PDFDocumentProxy; placeholder: PageSize } | null>(null)
  const pdf = loaded?.pdf ?? null
  const [failed, setFailed] = useState(false)
  const [current, setCurrent] = useState(1)
  const [width, setWidth] = useState(() => Math.max(200, window.innerWidth - SIDE_PADDING_PX * 2))
  const scrollerRef = useRef<HTMLDivElement>(null)
  const readyRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    // pdf.js transfers the buffer to its worker; give it a copy so React state stays intact.
    const task = pdfjs.getDocument({
      data: bytes.slice(),
      cMapUrl: assetUrl('cmaps/'),
      cMapPacked: true,
      standardFontDataUrl: assetUrl('standard_fonts/'),
      wasmUrl: assetUrl('wasm/'),
    })
    task.promise
      .then(async (doc) => {
        mark(`pdf loaded (${doc.numPages} pages)`)
        const first = (await doc.getPage(1)).getViewport({ scale: 1 })
        if (!cancelled) setLoaded({ pdf: doc, placeholder: { width: first.width, height: first.height } })
      })
      // A destroyed (cancelled) task also rejects; only real failures should show the error state.
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      void task.destroy()
    }
  }, [bytes])

  useEffect(() => {
    if (failed) onReady()
  }, [failed, onReady])

  useEffect(() => {
    const onResize = () => setWidth(Math.max(200, window.innerWidth - SIDE_PADDING_PX * 2))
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
      <div className="pdf__scroller" ref={scrollerRef} style={{ gap: PAGE_GAP_PX }}>
        {Array.from({ length: pdf.numPages }, (_, i) => (
          <PdfPage
            key={i}
            pdf={pdf}
            index={i}
            width={width}
            placeholder={loaded.placeholder}
            onRendered={handleRendered}
          />
        ))}
      </div>
      <div className="pdf__indicator" aria-live="polite">
        {current} / {pdf.numPages}
      </div>
    </div>
  )
}
