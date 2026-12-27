import { useEffect, useRef, useState } from 'react'
import { PptxViewer, RECOMMENDED_ZIP_LIMITS } from '@aiden0z/pptx-renderer'
import pdfModuleUrl from 'pdfjs-dist/build/pdf.min.mjs?url'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { toArrayBuffer } from '../documentSource'
import { StatusView } from '../components/StatusView'
import { latinFontsInPptx, OFFICE_SUBSTITUTES } from '../fonts/officeFonts'
import { mark } from '../timing'
import { fixSlideSymbols, keepInlineSymbolsFixed } from './pptx/symbolFonts'
import { usePptxReader } from './pptx/usePptxReader'
import { usePinchZoom } from '../zoom/usePinchZoom'
import type { RendererProps } from './types'
import './pptx.css'

/** Bundled stand-ins for the Office fonts this deck names; Android has none of them. */
function fontFacesFor(bytes: Uint8Array) {
  return [...latinFontsInPptx(bytes)].flatMap((family) =>
    (OFFICE_SUBSTITUTES[family] ?? []).map(({ url, weight, style }) => ({
      family,
      source: `url(${url})`,
      descriptors: { weight, style },
    })),
  )
}

/**
 * PPTX via @aiden0z/pptx-renderer (Apache-2.0), checked against PowerPoint exports. It replaced pptx-preview,
 * which dropped EMF pictures, all-caps text, layout decorations and pattern fills. EMF files with an
 * embedded bitmap or PDF preview render through the bundled pdf.js; Office fonts get metric-compatible
 * stand-ins. Slides mount as they scroll into view.
 */
export default function PptxRenderer({ bytes, onReady }: RendererProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [shown, setShown] = useState<PptxViewer | null>(null)
  usePptxReader(shown, scrollerRef)

  usePinchZoom({ scrollerRef, stageRef, contentRef: hostRef, layout: 'fill', layoutKey: bytes, blocks: '[data-slide-index]' })

  useEffect(() => {
    const host = hostRef.current
    const scroller = scrollerRef.current
    if (!host || !scroller) return
    const abort = new AbortController()
    let viewer: PptxViewer | undefined
    const releaseSymbols = keepInlineSymbolsFixed(host)

    PptxViewer.open(toArrayBuffer(bytes), host, {
      zipLimits: RECOMMENDED_ZIP_LIMITS,
      fitMode: 'contain',
      scrollContainer: scroller,
      lazyMedia: true,
      lazySlides: true,
      listOptions: { windowed: true, initialSlides: 3, batchSize: 4 },
      pdfjs: { moduleUrl: pdfModuleUrl, workerUrl: pdfWorkerUrl },
      fontFaces: fontFacesFor(bytes),
      onSlideRendered: (_index, element) => fixSlideSymbols(element),
      // Offline viewer: never fetch media linked from the internet.
      externalMedia: 'block',
      signal: abort.signal,
    })
      .then((opened) => {
        viewer = opened
        if (abort.signal.aborted) return opened.destroy()
        mark(`pptx rendered (${opened.slideCount} slides)`)
        if (opened.slideCount === 0) throw new Error('no slides parsed')
        setShown(opened)
        onReady()
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) return
        console.error('pptx render failed', error)
        setFailed(true)
        onReady()
      })
    return () => {
      abort.abort()
      releaseSymbols()
      viewer?.destroy()
    }
  }, [bytes, onReady])

  if (failed) {
    return <StatusView kind="error" title="Sunum açılamadı" message="Dosya bozuk olabilir ya da bu sunumda desteklenmeyen öğeler var." />
  }
  return (
    <div className="renderer pptx">
      <div className="pptx__scroller" ref={scrollerRef}>
        <div className="zoom-stage" ref={stageRef}>
          <div ref={hostRef} className="pptx__host" />
        </div>
      </div>
    </div>
  )
}
