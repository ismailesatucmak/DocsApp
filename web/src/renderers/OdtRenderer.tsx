import { useCallback } from 'react'
import { odtToHtml } from 'odf-kit/reader'
import { FlowDocument } from './flow/FlowDocument'
import { sanitizeDocumentHtml } from './flow/sanitize'
import type { RendererProps } from './types'

/** OpenDocument Text. odf-kit returns a raw HTML string, so it is sanitized before insertion. */
export default function OdtRenderer({ bytes, onReady }: RendererProps) {
  const build = useCallback(
    async (sheet: HTMLDivElement) => {
      sheet.replaceChildren(sanitizeDocumentHtml(odtToHtml(bytes)))
    },
    [bytes],
  )
  return <FlowDocument build={build} onReady={onReady} label="odt" errorTitle="ODT belgesi açılamadı" />
}
