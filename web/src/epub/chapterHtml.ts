import { scopeCss } from '../html/scopeCss'
import type { ZipReader } from '../zip/openZip'
import { resolvePath } from './parseEpub'

/** What a book's stylesheet may decide. Colours, fonts and sizes are the reader's, so any theme stays readable. */
const BOOK_STYLES = /^(text-align|text-indent|text-decoration|text-transform|font-style|font-weight|font-variant|vertical-align|margin|padding|display|float|clear|list-style|page-break|break-|white-space|border-(collapse|spacing))/

const HTML_VOID = 'area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr'
/** `<a id="x"/>` is complete in XHTML but opens an element in HTML. */
export const closeEmptyTags = (xhtml: string): string =>
  xhtml.replace(new RegExp(`<(?!(?:${HTML_VOID})\\b)([a-z][\\w:-]*)((?:\\s[^<>]*?)?)\\s*/>`, 'gi'), '<$1$2></$1>')

function parseChapter(text: string): Document {
  const strict = new DOMParser().parseFromString(text, 'application/xhtml+xml')
  if (!strict.querySelector('parsererror') && strict.querySelector('body')) return strict
  return new DOMParser().parseFromString(closeEmptyTags(text), 'text/html')
}

/** Ids are only unique within a chapter, so each is prefixed with the chapter's number. */
export const chapterId = (chapter: number, id = '') => `b${chapter}-${id}`

export interface Chapter {
  /** Still to be sanitized. Pictures carry their package path in `data-src`. */
  html: string
  stylesheets: string[]
}

export function readChapter(zip: ZipReader, path: string, index: number, chapterOf: ReadonlyMap<string, number>): Chapter {
  const page = parseChapter(zip.text(path) ?? '')
  const stylesheets = [...page.querySelectorAll('link')]
    .filter((link) => /stylesheet/i.test(link.getAttribute('rel') ?? ''))
    .map((link) => resolvePath(path, link.getAttribute('href') ?? ''))
    .filter((href): href is string => !!href)

  const holder = document.implementation.createHTMLDocument('')
  const body = holder.importNode(page.querySelector('body') ?? page.documentElement, true) as Element
  for (const el of body.querySelectorAll('script, style, link')) el.remove()
  for (const el of body.querySelectorAll('[style]')) el.removeAttribute('style')
  for (const el of body.querySelectorAll('[id]')) el.id = chapterId(index, el.id)
  for (const anchor of body.querySelectorAll('a[name]:not([id])')) anchor.id = chapterId(index, anchor.getAttribute('name')!)
  for (const link of body.querySelectorAll('a[href]')) {
    const target = resolvePath(path, link.getAttribute('href')!)
    if (target === null) continue
    const href = localHref(target, chapterOf)
    if (href) link.setAttribute('href', href)
    else link.removeAttribute('href')
  }
  for (const picture of body.querySelectorAll('img, image')) {
    const source = picture.getAttribute('src') ?? picture.getAttribute('href') ?? picture.getAttribute('xlink:href') ?? ''
    for (const name of ['src', 'srcset', 'href', 'xlink:href']) picture.removeAttribute(name)
    const target = resolvePath(path, source)
    if (target) picture.setAttribute('data-src', target)
  }
  return { html: body.innerHTML, stylesheets }
}

/** Turns a package path into a link inside the page that holds all chapters. */
export function localHref(target: string, chapterOf: ReadonlyMap<string, number>): string | null {
  const [path, id] = target.split('#', 2)
  const chapter = chapterOf.get(path)
  return chapter === undefined ? null : `#${chapterId(chapter, id)}`
}

export const bookCss = (css: string, scope: string) => scopeCss(css, scope, (property) => BOOK_STYLES.test(property))
