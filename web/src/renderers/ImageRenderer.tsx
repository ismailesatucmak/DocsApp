import { useEffect, useRef, useState } from 'react'
import { StatusView } from '../components/StatusView'
import { registerReader } from '../reader/readerApi'
import { usePinchZoom } from '../zoom/usePinchZoom'
import type { RendererProps } from './types'
import './image.css'

const TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  // Converted by the phone (documentSource.ts).
  heic: 'image/jpeg',
  heif: 'image/jpeg',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
}

/** A picture, fitted to the screen. As an <img>, an SVG can't run scripts. */
export default function ImageRenderer({ bytes, ext, name, onReady }: RendererProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<'loading' | 'shown' | 'failed'>('loading')

  useEffect(() => {
    const created = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: TYPES[ext] ?? `image/${ext}` }))
    setUrl(created)
    return () => URL.revokeObjectURL(created)
  }, [bytes, ext])

  usePinchZoom({ scrollerRef, stageRef, contentRef: imageRef, layout: 'fit', layoutKey: status })
  useEffect(() => {
    if (status !== 'shown') return
    const image = imageRef.current
    const landscape = !!image && image.naturalWidth > image.naturalHeight
    return registerReader({ print: { prepare: async () => ({ landscape }), finish: () => {} } })
  }, [status])

  const finish = (next: 'shown' | 'failed') => {
    setStatus(next)
    requestAnimationFrame(() => onReady())
  }
  if (status === 'failed') {
    return <StatusView kind="error" title="Resim açılamadı" message="Dosya bozuk olabilir ya da bu telefon bu resim biçimini desteklemiyor olabilir." />
  }
  return (
    <div className="renderer image">
      <div className="image__scroller" ref={scrollerRef}>
        <div className="image__stage zoom-stage" ref={stageRef}>
          {url && <img ref={imageRef} src={url} alt={name} onLoad={() => finish('shown')} onError={() => finish('failed')} />}
        </div>
      </div>
    </div>
  )
}
