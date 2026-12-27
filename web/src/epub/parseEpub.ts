import type { ZipReader } from '../zip/openZip'

export interface EpubChapter {
  /** Path inside the package. */
  path: string
}

export interface TocEntry {
  title: string
  level: number
  /** Package path with an optional `#id`. */
  target: string
}

export interface Epub {
  chapters: EpubChapter[]
  toc: TocEntry[]
}

export class ProtectedBookError extends Error {}

/** Resolves [href] against the file it is written in. Null for links that leave the package. */
export function resolvePath(base: string, href: string): string | null {
  if (/^[a-z][a-z\d+.-]*:/i.test(href)) return null
  const [path, id] = href.split('#', 2)
  let decoded = path
  try {
    decoded = decodeURIComponent(path)
  } catch {
    // A stray "%" in a file name.
  }
  const parts = !decoded ? base.split('/') : decoded.startsWith('/') ? [] : base.split('/').slice(0, -1)
  for (const part of decoded.split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/') + (id ? `#${id}` : '')
}

const parseXml = (text: string) => new DOMParser().parseFromString(text, 'application/xml')
/** By local name: books write these with and without namespace prefixes. */
const all = (root: Document | Element, name: string) => [...root.getElementsByTagName('*')].filter((el) => localName(el) === name)
const localName = (el: Element) => (el.localName ?? el.tagName).split(':').pop()!.toLowerCase()
const childrenOf = (el: Element, name: string) => [...el.children].filter((child) => localName(child) === name)
const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

/** Scrambled fonts are common and harmless; an encrypted chapter means the shop's copy protection. */
function isProtected(zip: ZipReader): boolean {
  const xml = zip.text('META-INF/encryption.xml')
  return !!xml && /URI="[^"]+\.x?html?"/i.test(xml)
}

function readNcx(zip: ZipReader, path: string): TocEntry[] {
  const xml = zip.text(path)
  if (!xml) return []
  const walk = (parent: Element, level: number): TocEntry[] =>
    childrenOf(parent, 'navpoint').flatMap((point) => {
      const title = clean(childrenOf(point, 'navlabel')[0]?.textContent)
      const target = resolvePath(path, childrenOf(point, 'content')[0]?.getAttribute('src') ?? '')
      return [...(title && target ? [{ title, level, target }] : []), ...walk(point, level + 1)]
    })
  const map = all(parseXml(xml), 'navmap')[0]
  return map ? walk(map, 0) : []
}

function readNav(zip: ZipReader, path: string): TocEntry[] {
  const xml = zip.text(path)
  if (!xml) return []
  const navs = all(parseXml(xml), 'nav')
  const nav = navs.find((el) => (el.getAttribute('epub:type') ?? '').split(/\s+/).includes('toc')) ?? navs[0]
  const walk = (list: Element, level: number): TocEntry[] =>
    childrenOf(list, 'li').flatMap((item) => {
      const link = childrenOf(item, 'a')[0]
      const title = clean((link ?? childrenOf(item, 'span')[0])?.textContent)
      const target = link && resolvePath(path, link.getAttribute('href') ?? '')
      const nested = childrenOf(item, 'ol').flatMap((ol) => walk(ol, level + 1))
      return [...(title && target ? [{ title, level, target }] : []), ...nested]
    })
  return nav ? childrenOf(nav, 'ol').flatMap((ol) => walk(ol, 0)) : []
}

export function parseEpub(zip: ZipReader): Epub {
  if (isProtected(zip)) throw new ProtectedBookError()
  const container = zip.text('META-INF/container.xml')
  const packagePath =
    (container && all(parseXml(container), 'rootfile')[0]?.getAttribute('full-path')) ?? [...zip.names].find((name) => name.endsWith('.opf'))
  const packageXml = packagePath && zip.text(packagePath)
  if (!packageXml) throw new Error('no package document')
  const opf = parseXml(packageXml)

  const items = new Map(
    all(opf, 'item').map((item) => [
      item.getAttribute('id') ?? '',
      {
        path: resolvePath(packagePath, item.getAttribute('href') ?? '') ?? '',
        type: item.getAttribute('media-type') ?? '',
        properties: (item.getAttribute('properties') ?? '').split(/\s+/),
      },
    ]),
  )
  const chapters = all(opf, 'itemref')
    .map((ref) => items.get(ref.getAttribute('idref') ?? '')?.path ?? '')
    .filter((path) => zip.names.has(path))
    .map((path) => ({ path }))
  if (!chapters.length) throw new Error('empty book')

  const nav = [...items.values()].find((item) => item.properties.includes('nav'))
  const ncx = [...items.values()].find((item) => item.type === 'application/x-dtbncx+xml')
  const toc = nav ? readNav(zip, nav.path) : []
  return { chapters, toc: toc.length || !ncx ? toc : readNcx(zip, ncx.path) }
}
