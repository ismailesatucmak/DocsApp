import { useCallback } from 'react'
import { parseHtml } from '../html/parseHtml'
import { ArticleDocument } from './article/ArticleDocument'
import { sanitizeDocumentHtml } from './flow/sanitize'
import type { RendererProps } from './types'

/** A saved web page: its own layout and styles, without scripts and without anything from the internet. */
export default function HtmlRenderer({ bytes, onReady }: RendererProps) {
  const build = useCallback(
    async (body: HTMLDivElement) => {
      const { html, css } = parseHtml(bytes, '.article__body')
      const style = document.createElement('style')
      style.textContent = css
      body.replaceChildren(style, sanitizeDocumentHtml(html))
    },
    [bytes],
  )
  return <ArticleDocument build={build} onReady={onReady} look="page" errorTitle="Sayfa açılamadı" />
}
