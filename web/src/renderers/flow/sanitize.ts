import DOMPurify from 'dompurify'

/**
 * Document-derived markup runs on the same origin as the native bridge, so it must never carry script:
 * DOMPurify strips <script>, event handlers and javascript: URLs while keeping layout, images (data:) and SVG.
 */
export function sanitizeDocumentHtml(html: string): DocumentFragment {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'base', 'meta', 'link'],
  })
}
