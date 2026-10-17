import { useCallback, useRef } from 'react'
import { DocxEditor, useFonts } from '@docx-editor.dev/react'
import { packagedFonts } from '@docx-editor.dev/fonts'
import '@docx-editor.dev/core/styles/editor.css'
import { mark } from '../timing'
import type { RendererProps } from './types'

const FIT_PAGE_WIDTH = { type: 'fit', fit: 'pageWidth' } as const
const PAGE_SELECTOR = '.docx-page'

/** Resolves on the first frame after a page element exists inside [root]. */
function whenFirstPagePainted(root: HTMLElement, done: () => void): () => void {
  let frame = 0
  const finish = () => {
    observer.disconnect()
    frame = requestAnimationFrame(() => (frame = requestAnimationFrame(done)))
  }
  const observer = new MutationObserver(() => {
    if (root.querySelector(PAGE_SELECTOR)) finish()
  })
  if (root.querySelector(PAGE_SELECTOR)) finish()
  else observer.observe(root, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
}

export default function DocxRenderer({ bytes, theme, name, onReady }: RendererProps) {
  // Bundled metric-compatible substitutes (Calibri, Cambria, Times…) so line and page breaks match Word.
  // They ship inside the APK; no font is ever fetched from the network.
  const fonts = useFonts(packagedFonts())
  const rootRef = useRef<HTMLDivElement>(null)

  const handleReady = useCallback(() => {
    mark('docx editor ready')
    const root = rootRef.current
    if (!root) return onReady()
    whenFirstPagePainted(root, () => {
      mark('docx first page painted')
      onReady()
    })
  }, [onReady])

  return (
    <div className="renderer renderer--docx" ref={rootRef}>
      <DocxEditor
        document={bytes}
        fonts={fonts}
        mode="view"
        chrome={false}
        title={name}
        colorMode={theme}
        zoomMode={FIT_PAGE_WIDTH}
        contextMenu={false}
        hyperlinkPopup={false}
        onReady={handleReady}
        onFontError={(error: unknown) => mark(`font error ${String(error)}`)}
      />
    </div>
  )
}
