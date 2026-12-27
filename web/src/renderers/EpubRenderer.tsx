import { useCallback } from 'react'
import { DocumentLoadError } from '../documentSource'
import { bookCss, chapterId, localHref, readChapter } from '../epub/chapterHtml'
import { ProtectedBookError, parseEpub, type Epub } from '../epub/parseEpub'
import { openZip, type ZipReader } from '../zip/openZip'
import { ArticleDocument } from './article/ArticleDocument'
import { sanitizeDocumentHtml } from './flow/sanitize'
import type { RendererProps } from './types'

const MAX_PRINTED_PICTURES = 100
const PICTURES_AHEAD = '1500px'
const PICTURE_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
}

function readBook(zip: ZipReader): Epub {
  try {
    return parseEpub(zip)
  } catch (error) {
    if (error instanceof ProtectedBookError) {
      throw new DocumentLoadError('Kitap, satın alındığı mağazanın kopya korumasıyla (DRM) kilitli; yalnızca o mağazanın uygulamasında açılır.')
    }
    throw error
  }
}

/** Unpacks pictures as they come near the screen; a book can hold far more of them than fits in memory. */
function loadPicturesNear(body: HTMLElement, zip: ZipReader) {
  const urls: string[] = []
  const load = (picture: Element) => {
    const path = picture.getAttribute('data-src')!
    const data = zip.read(path)
    if (!data) return picture.remove()
    const type = PICTURE_TYPES[path.split('.').pop()!.toLowerCase()] ?? ''
    const url = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type }))
    urls.push(url)
    picture.setAttribute(picture.localName === 'img' ? 'src' : 'href', url)
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        load(target)
      }
    },
    { root: body.closest('.article__scroller'), rootMargin: PICTURES_AHEAD },
  )
  for (const picture of body.querySelectorAll('[data-src]')) observer.observe(picture)
  return {
    dispose: () => {
      observer.disconnect()
      urls.forEach((url) => URL.revokeObjectURL(url))
    },
    beforePrint: async () => {
      const printed = [...body.querySelectorAll('[data-src]:not([src], [href])')].filter((el) => !el.closest('.print-cut'))
      printed.slice(0, MAX_PRINTED_PICTURES).forEach(load)
      const images = [...body.querySelectorAll<HTMLImageElement>('img[src]')].filter((img) => !img.closest('.print-cut'))
      await Promise.allSettled(images.map((img) => img.decode()))
    },
  }
}

export default function EpubRenderer({ bytes, onReady }: RendererProps) {
  const build = useCallback(
    async (body: HTMLDivElement) => {
      const zip = openZip(bytes)
      const book = readBook(zip)
      const chapterOf = new Map(book.chapters.map(({ path }, i) => [path, i]))
      const sheets = new Map<string, number>()
      const chapters = book.chapters.map(({ path }, i) => {
        const { html, stylesheets } = readChapter(zip, path, i, chapterOf)
        for (const sheet of stylesheets) if (!sheets.has(sheet)) sheets.set(sheet, sheets.size)
        const section = document.createElement('section')
        section.className = ['article__chapter', ...stylesheets.map((sheet) => `book-css-${sheets.get(sheet)}`)].join(' ')
        section.id = chapterId(i)
        section.append(sanitizeDocumentHtml(html))
        return section
      })
      const style = document.createElement('style')
      style.textContent = [...sheets].map(([path, i]) => bookCss(zip.text(path) ?? '', `.article__body .book-css-${i}`)).join('\n')
      body.replaceChildren(style, ...chapters)
      return {
        ...loadPicturesNear(body, zip),
        outline: book.toc.map(({ title, level, target }) => ({
          title,
          level,
          open: () => {
            const id = localHref(target, chapterOf)?.slice(1)
            const chapter = chapterOf.get(target.split('#')[0])
            const place = (id && document.getElementById(id)) || (chapter !== undefined && document.getElementById(chapterId(chapter)))
            if (place) place.scrollIntoView({ block: 'start' })
          },
        })),
      }
    },
    [bytes],
  )
  return <ArticleDocument build={build} onReady={onReady} look="book" errorTitle="Kitap açılamadı" />
}
