import { useEffect, useRef, useState } from 'react'
import { StatusView } from '../../components/StatusView'
import { mark } from '../../timing'
import './flow.css'

interface FlowDocumentProps {
  /** Fills the sheet element with already-sanitized content. */
  build: (sheet: HTMLDivElement) => Promise<void>
  onReady: () => void
  label: string
  errorTitle: string
}

const SHEET_PADDING_PX = 24

/**
 * Shared "paper" view for formats converted to HTML (DOC, RTF, ODT): one white sheet, scaled down with CSS zoom
 * when the converted layout is wider than the phone so nothing needs horizontal scrolling.
 */
export function FlowDocument({ build, onReady, label, errorTitle }: FlowDocumentProps) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return
    let cancelled = false
    build(sheet)
      .then(() => {
        if (cancelled) return
        const available = (sheet.parentElement?.clientWidth ?? window.innerWidth) - SHEET_PADDING_PX
        const natural = sheet.scrollWidth
        if (natural > available) sheet.style.setProperty('zoom', String(available / natural))
        mark(`${label} rendered`)
        requestAnimationFrame(() => onReady())
      })
      .catch(() => {
        if (cancelled) return
        setFailed(true)
        onReady()
      })
    return () => {
      cancelled = true
    }
  }, [build, onReady, label])

  if (failed) {
    return <StatusView kind="error" title={errorTitle} message="Dosya bozuk olabilir ya da bu belgede desteklenmeyen öğeler var." />
  }
  return (
    <div className="renderer flow">
      <div className="flow__scroller">
        <div ref={sheetRef} className="flow__sheet" />
      </div>
    </div>
  )
}
