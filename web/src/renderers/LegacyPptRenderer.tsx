import { useEffect, useRef, useState } from 'react'
import type { MountedPptViewer, PptViewerRuntime } from '@file-viewer/ppt'
import { StatusView } from '../components/StatusView'
import { mark } from '../timing'
import { usePinchZoom } from '../zoom/usePinchZoom'
import type { RendererProps } from './types'
import './legacy-ppt.css'

// Must match the version copied by scripts/copy-runtime-assets.mjs (package.json pins it exactly).
const RUNTIME_VERSION = '0.3.6'

/**
 * PowerPoint 97–2003 (.ppt) via the @file-viewer/ppt runtime. Its license requires the unmodified runtime and a
 * visible "Flyfish Viewer" watermark on every slide, so the files are served as-is from public/vendor/ and
 * loaded at runtime instead of being bundled.
 */
async function loadRuntime(): Promise<PptViewerRuntime> {
  const base = new URL(`vendor/file-viewer/ppt/${RUNTIME_VERSION}/`, document.baseURI)
  const module = (await import(/* @vite-ignore */ new URL('index.mjs', base).href)) as typeof import('@file-viewer/ppt')
  return module.createPptViewer({
    wasmUrl: new URL('ppt-native.wasm', base),
    // Required: the runtime verifies this font pack before rendering any slide.
    fontUrl: new URL('ppt-font-cjk.otf', base),
    workerUrl: new URL('worker.mjs', base),
    // Frames are re-rendered natively when scrolled back into view; no IndexedDB cache needed.
    cache: false,
  })
}

export default function LegacyPptRenderer({ bytes, onReady }: RendererProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  usePinchZoom({ scrollerRef, stageRef, contentRef: hostRef, layout: 'fill', layoutKey: bytes, blocks: '.legacy-ppt__deck > section' })

  useEffect(() => {
    const host = hostRef.current
    const scroller = scrollerRef.current
    if (!host || !scroller) return
    let cancelled = false
    let runtime: PptViewerRuntime | undefined
    let mounted: MountedPptViewer | undefined

    const run = async () => {
      runtime = await loadRuntime()
      if (cancelled) return
      mounted = await runtime.mount(host, bytes.slice(), { scrollRoot: scroller, className: 'legacy-ppt__deck' })
      mark(`ppt mounted (${mounted.document.slideCount} slides, ${runtime.mode})`)
      if (mounted.document.slideCount === 0) throw new Error('no slides')
      await mounted.renderSlide(0)
    }
    run()
      .then(() => !cancelled && onReady())
      .catch((error: unknown) => {
        mark(`ppt failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`)
        if (cancelled) return
        setFailed(true)
        onReady()
      })
    return () => {
      cancelled = true
      void mounted?.close()
      void runtime?.close()
    }
  }, [bytes, onReady])

  if (failed) {
    return <StatusView kind="error" title="Sunum açılamadı" message="Dosya bozuk olabilir ya da bu sunum desteklenmiyor." />
  }
  return (
    <div className="renderer legacy-ppt">
      <div ref={scrollerRef} className="legacy-ppt__scroller">
        <div className="zoom-stage" ref={stageRef}>
          <div ref={hostRef} className="legacy-ppt__host" />
        </div>
      </div>
    </div>
  )
}
