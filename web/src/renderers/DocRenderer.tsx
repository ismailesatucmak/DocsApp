import { useCallback } from 'react'
import { mountMsDoc, parseMsDocToHtml } from '@file-viewer/doc'
import { FlowDocument } from './flow/FlowDocument'
import type { RendererProps } from './types'

/** Word 97–2003 (.doc). mountMsDoc sanitizes the converted HTML with DOMPurify before inserting it. */
export default function DocRenderer({ bytes, onReady }: RendererProps) {
  const build = useCallback(
    async (sheet: HTMLDivElement) => {
      const rendered = await parseMsDocToHtml(bytes)
      mountMsDoc(sheet, rendered)
    },
    [bytes],
  )
  return <FlowDocument build={build} onReady={onReady} label="doc" errorTitle="Word belgesi açılamadı" />
}
