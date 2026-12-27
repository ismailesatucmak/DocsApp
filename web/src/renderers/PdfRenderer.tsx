import { useCallback, useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PasswordForm } from '../components/PasswordForm'
import { StatusView } from '../components/StatusView'
import { documentSize } from '../documentSource'
import { postEvent } from '../editing/bridge'
import { mark } from '../timing'
import { usePinchZoom } from '../zoom/usePinchZoom'
import type { PageSize } from './pdf/canvasScale'
import { DiskRange, RANGE_CHUNK_BYTES } from './pdf/diskRange'
import { PdfPage } from './pdf/PdfPage'
import { usePdfReader } from './pdf/usePdfReader'
import type { RendererProps } from './types'
import './pdf.css'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Copied into the bundle by scripts/copy-pdfjs-assets.mjs so CJK text, base-14 fonts and JPEG2000 work offline.
const assetUrl = (path: string) => new URL(`pdfjs/${path}`, document.baseURI).href
const PAGE_GAP_PX = 12
const SIDE_PADDING_PX = 12

const pageWidth = () => Math.max(200, window.innerWidth - SIDE_PADDING_PX * 2)

export default function PdfRenderer({ onReady }: RendererProps) {
  const [loaded, setLoaded] = useState<{ pdf: PDFDocumentProxy; placeholder: PageSize } | null>(null)
  const pdf = loaded?.pdf ?? null
  const [failed, setFailed] = useState(false)
  /** Set while a protected file waits for its password. */
  const [password, setPassword] = useState<{ wrong: boolean; busy: boolean; submit: (password: string) => void } | null>(null)
  const [current, setCurrent] = useState(1)
  const currentRef = useRef(1)
  currentRef.current = current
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

  const { openDestination } = usePdfReader(pdf, scrollerRef, currentRef)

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
      task.onPassword = (update: (password: string) => void, reason: number) => {
        if (cancelled) return
        postEvent({ type: 'askPassword' })
        setPassword({
          wrong: reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD,
          busy: false,
          submit: (typed) => {
            setPassword((now) => now && { ...now, wrong: false, busy: true })
            update(typed)
          },
        })
      }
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
    if (failed || password) onReady()
  }, [failed, password, onReady])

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
  // The first one painted may be any page: a document reopens where it was left.
  const handleRendered = useCallback(() => {
    if (readyRef.current) return
    readyRef.current = true
    mark('pdf first page painted')
    onReady()
  }, [onReady])

  if (failed) {
    return <StatusView kind="error" title="PDF açılamadı" message="Dosya bozuk olabilir." />
  }
  if (!loaded || !pdf) return password && <PasswordForm wrong={password.wrong} busy={password.busy} onSubmit={password.submit} />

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
                onDestination={openDestination}
              />
            ))}
          </div>
        </div>
      </div>
      <button type="button" className="pdf__indicator" aria-label={`Sayfa ${current} / ${pdf.numPages}, sayfaya git`} onClick={() => postEvent({ type: 'askPage' })}>
        {current} / {pdf.numPages}
      </button>
    </div>
  )
}
