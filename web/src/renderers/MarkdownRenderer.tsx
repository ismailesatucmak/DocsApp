import { useCallback } from 'react'
import { marked } from 'marked'
import { dropOutsidePictures } from '../html/parseHtml'
import { decodeText } from '../text/decodeText'
import { ArticleDocument } from './article/ArticleDocument'
import { sanitizeDocumentHtml } from './flow/sanitize'
import TextRenderer from './TextRenderer'
import type { RendererProps } from './types'

/** Longer files are shown as plain text, which draws only what is near the screen. */
const MAX_FORMATTED_BYTES = 3_000_000
const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/

/** The heading id GitHub gives, which links inside a Markdown file point to. */
export const headingId = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')

export default function MarkdownRenderer(props: RendererProps) {
  const { bytes, onReady } = props
  const build = useCallback(
    async (body: HTMLDivElement) => {
      const html = marked.parse(decodeText(bytes).replace(FRONT_MATTER, ''), { gfm: true, async: false })
      const page = new DOMParser().parseFromString(html, 'text/html')
      dropOutsidePictures(page)
      const content = sanitizeDocumentHtml(page.body.innerHTML)
      for (const heading of content.querySelectorAll('h1, h2, h3, h4, h5, h6')) heading.id ||= headingId(heading.textContent ?? '')
      body.replaceChildren(content)
    },
    [bytes],
  )
  if (bytes.byteLength > MAX_FORMATTED_BYTES) return <TextRenderer {...props} />
  return <ArticleDocument build={build} onReady={onReady} errorTitle="Belge açılamadı" />
}
