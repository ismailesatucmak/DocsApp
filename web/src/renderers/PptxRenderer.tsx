import { useEffect, useRef, useState } from 'react'
import { init } from 'pptx-preview'
import { StatusView } from '../components/StatusView'
import { mark } from '../timing'
import type { RendererProps } from './types'
import './pptx.css'

const SIDE_PADDING_PX = 12
const DEFAULT_ASPECT = 9 / 16

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

export default function PptxRenderer({ bytes, onReady }: RendererProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let previewer: ReturnType<typeof init> | undefined
    const width = Math.max(200, window.innerWidth - SIDE_PADDING_PX * 2)

    const run = async () => {
      // Read slide dimensions first so slides are rendered at their real aspect ratio (4:3 or 16:9).
      const probeHost = document.createElement('div')
      const probe = init(probeHost, { mode: 'list', width, height: Math.round(width * DEFAULT_ASPECT) })
      const pptx = await probe.load(toArrayBuffer(bytes))
      probe.destroy()
      const aspect = pptx.width && pptx.height ? pptx.height / pptx.width : DEFAULT_ASPECT
      if (cancelled) return
      previewer = init(host, { mode: 'list', width, height: Math.round(width * aspect) })
      await previewer.preview(toArrayBuffer(bytes))
      mark(`pptx rendered (${previewer.slideCount} slides)`)
      // pptx-preview swallows parse errors internally and just yields no slides.
      if (previewer.slideCount === 0) throw new Error('no slides parsed')
    }

    run()
      .then(() => !cancelled && onReady())
      .catch(() => {
        if (cancelled) return
        setFailed(true)
        onReady()
      })
    return () => {
      cancelled = true
      previewer?.destroy()
    }
  }, [bytes, onReady])

  if (failed) {
    return <StatusView kind="error" title="Sunum açılamadı" message="Dosya bozuk olabilir ya da bu sunumda desteklenmeyen öğeler var." />
  }
  return (
    <div className="renderer pptx">
      <div className="pptx__scroller">
        <div ref={hostRef} className="pptx__host" />
      </div>
    </div>
  )
}
