import { useEffect, useMemo, useRef } from 'react'
import { decodeText, prettyIfJson, MAX_TEXT_BYTES } from '../text/decodeText'
import { usePinchZoom } from '../zoom/usePinchZoom'
import type { RendererProps } from './types'
import './text.css'

const MONOSPACE_EXTENSIONS = new Set(['json', 'xml', 'log'])

export default function TextRenderer({ bytes, ext, onReady }: RendererProps) {
  const { text, truncated } = useMemo(() => {
    const decoded = decodeText(bytes)
    return { ...decoded, text: ext === 'json' ? prettyIfJson(decoded.text) : decoded.text }
  }, [bytes, ext])

  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLPreElement>(null)
  const mono = MONOSPACE_EXTENSIONS.has(ext)
  usePinchZoom({ scrollerRef, stageRef, contentRef: bodyRef, layout: 'wrap', layoutKey: text })

  useEffect(() => {
    requestAnimationFrame(() => onReady())
  }, [onReady])

  return (
    <div className="renderer text">
      {truncated && (
        <p className="text__notice" role="note">
          Büyük dosya: ilk {Math.round(MAX_TEXT_BYTES / 1_000_000)} MB gösteriliyor.
        </p>
      )}
      <div className="text__scroller" ref={scrollerRef}>
        <div ref={stageRef} className={mono ? 'text__stage zoom-stage' : 'text__stage'}>
          <pre ref={bodyRef} className={mono ? 'text__body text__body--mono' : 'text__body'}>
            {text}
          </pre>
        </div>
      </div>
    </div>
  )
}
