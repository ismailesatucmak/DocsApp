import { useEffect, useRef, useState } from 'react'
import { StatusView } from '../../components/StatusView'
import { mark } from '../../timing'
import { usePinchZoom } from '../../zoom/usePinchZoom'
import { pageFor } from './pageSize'
import './officeFonts.css'
import './flow.css'

interface FlowDocumentProps {
  /** Fills the sheet element with already-sanitized content. */
  build: (sheet: HTMLDivElement) => Promise<void>
  onReady: () => void
  label: string
  errorTitle: string
}

/** Widens the page (to landscape, or beyond) when the converted content is wider than portrait A4. */
function fitPageToContent(sheet: HTMLDivElement) {
  // Text wraps to any width; only fixed-width content (tables, pictures) decides the page width.
  // Measure at 100%: usePinchZoom re-applies the fit zoom once the page is built.
  sheet.style.setProperty('zoom', '1')
  const contentLeft = sheet.getBoundingClientRect().left + parseFloat(getComputedStyle(sheet).paddingLeft)
  let contentWidth = 0
  for (const element of sheet.querySelectorAll('table, img, svg, canvas')) {
    contentWidth = Math.max(contentWidth, element.getBoundingClientRect().right - contentLeft)
  }
  const page = pageFor(contentWidth)
  sheet.style.width = `${page.width}px`
  sheet.style.minHeight = `${page.minHeight}px`
}

/**
 * Shared page view for formats converted to HTML (DOC, RTF, ODT). Like Word's print layout, the text is laid out
 * on an A4 page (landscape when the content needs it) with the document's own table widths, then fitted to the screen; pinch or +/− to read.
 * (Reflowing to the phone width broke justified text and squeezed tables until words split mid-word.)
 */
export function FlowDocument({ build, onReady, label, errorTitle }: FlowDocumentProps) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [built, setBuilt] = useState(false)

  usePinchZoom({ scrollerRef, stageRef, contentRef: sheetRef, layout: 'fit', layoutKey: built, blocks: '.flow__sheet' })

  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return
    let cancelled = false
    build(sheet)
      .then(() => {
        if (cancelled) return
        fitPageToContent(sheet)
        setBuilt(true)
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
      <div className="flow__scroller" ref={scrollerRef}>
        <div className="flow__stage" ref={stageRef}>
          <div ref={sheetRef} className="flow__sheet" />
        </div>
      </div>
    </div>
  )
}
