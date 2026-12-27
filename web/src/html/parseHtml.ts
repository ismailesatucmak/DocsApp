import { decodeText } from '../text/decodeText'
import { scopeCss } from './scopeCss'

const HEAD_BYTES = 4096
const CHARSET = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i

/** Uses the encoding the page declares; many older Turkish pages are ISO-8859-9. */
export function decodeHtml(bytes: Uint8Array): string {
  const label = CHARSET.exec(new TextDecoder('latin1').decode(bytes.subarray(0, HEAD_BYTES)))?.[1]
  const marked = bytes[0] === 0xff || bytes[0] === 0xfe
  if (label && !marked && !/^utf-?(8|16)/i.test(label)) {
    try {
      return new TextDecoder(label).decode(bytes)
    } catch {
      // Unknown name: guess below.
    }
  }
  return decodeText(bytes)
}

/** The app is offline and can't see files next to this one, so only pictures inside the page can be shown. */
export function dropOutsidePictures(root: ParentNode): void {
  for (const img of root.querySelectorAll('img')) {
    img.removeAttribute('srcset')
    if (/^data:/i.test(img.getAttribute('src') ?? '')) continue
    const label = document.createElement('span')
    label.className = 'article__missing'
    label.textContent = img.getAttribute('alt')?.trim() || 'Resim'
    img.replaceWith(label)
  }
  for (const source of root.querySelectorAll('picture source')) source.remove()
}

/** The page's markup, still to be sanitized, and its styles limited to [scope]. */
export function parseHtml(bytes: Uint8Array, scope: string): { html: string; css: string } {
  const page = new DOMParser().parseFromString(decodeHtml(bytes), 'text/html')
  const css = [...page.querySelectorAll('style')].map((style) => {
    const media = style.getAttribute('media')
    const text = style.textContent ?? ''
    return scopeCss(media ? `@media ${media}{${text}}` : text, scope)
  })
  for (const el of page.querySelectorAll('style, script, noscript, template')) el.remove()
  dropOutsidePictures(page)
  return { html: page.body.innerHTML, css: css.join('\n') }
}
