import { useCallback } from 'react'
import { EMFJS, RTFJS, WMFJS } from 'rtf.js'
import { FlowDocument } from './flow/FlowDocument'
import { sanitizeDocumentHtml } from './flow/sanitize'
import type { RendererProps } from './types'

RTFJS.loggingEnabled(false)
WMFJS.loggingEnabled(false)
EMFJS.loggingEnabled(false)

/** Rich Text Format, including embedded WMF/EMF pictures. Output is serialized and re-sanitized before display. */
export default function RtfRenderer({ bytes, onReady }: RendererProps) {
  const build = useCallback(
    async (sheet: HTMLDivElement) => {
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      // Word stores many pictures twice (a modern blip plus a legacy WMF/EMF fallback); show only one.
      const elements = await new RTFJS.Document(buffer, {
        onPicture: (isLegacy, create) => (isLegacy === true ? document.createElement('span') : create()),
      }).render()
      const html = elements.map((el) => el.outerHTML).join('')
      sheet.replaceChildren(sanitizeDocumentHtml(html))
    },
    [bytes],
  )
  return <FlowDocument build={build} onReady={onReady} label="rtf" errorTitle="RTF belgesi açılamadı" />
}
