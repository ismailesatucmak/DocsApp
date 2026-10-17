import { useEffect, useMemo } from 'react'
import { decodeText, prettyIfJson, MAX_TEXT_BYTES } from '../text/decodeText'
import type { RendererProps } from './types'
import './text.css'

const MONOSPACE_EXTENSIONS = new Set(['json', 'xml', 'log'])

export default function TextRenderer({ bytes, ext, onReady }: RendererProps) {
  const { text, truncated } = useMemo(() => {
    const decoded = decodeText(bytes)
    return { ...decoded, text: ext === 'json' ? prettyIfJson(decoded.text) : decoded.text }
  }, [bytes, ext])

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
      <div className="text__scroller">
        <pre className={MONOSPACE_EXTENSIONS.has(ext) ? 'text__body text__body--mono' : 'text__body'}>{text}</pre>
      </div>
    </div>
  )
}
