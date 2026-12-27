// @vitest-environment happy-dom
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { openZip } from '../zip/openZip'
import { closeEmptyTags, localHref } from './chapterHtml'
import { ProtectedBookError, parseEpub, resolvePath } from './parseEpub'

const CONTAINER = '<container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>'
const opf = (items: string) => `<package><manifest>
  <item id="a" href="text/bir.xhtml" media-type="application/xhtml+xml"/>
  <item id="b" href="text/iki%20son.xhtml" media-type="application/xhtml+xml"/>${items}</manifest>
  <spine><itemref idref="b"/><itemref idref="a"/><itemref idref="yok"/></spine></package>`
const book = (files: Record<string, string>) =>
  openZip(
    zipSync(
      Object.fromEntries(
        Object.entries({ 'META-INF/container.xml': CONTAINER, 'OEBPS/text/bir.xhtml': '<p/>', 'OEBPS/text/iki son.xhtml': '<p/>', ...files }).map(
          ([name, text]) => [name, strToU8(text)],
        ),
      ),
    ),
  )

describe('resolvePath', () => {
  it('resolves against the file holding the link', () => {
    expect(resolvePath('OEBPS/text/bir.xhtml', '../img/a%20b.png')).toBe('OEBPS/img/a b.png')
    expect(resolvePath('OEBPS/text/bir.xhtml', '#not1')).toBe('OEBPS/text/bir.xhtml#not1')
    expect(resolvePath('OEBPS/text/bir.xhtml', 'iki.xhtml#x')).toBe('OEBPS/text/iki.xhtml#x')
    expect(resolvePath('a.xhtml', 'https://example.com')).toBeNull()
  })
})

describe('parseEpub', () => {
  it('lists chapters in reading order and skips missing ones', () => {
    const { chapters } = parseEpub(book({ 'OEBPS/book.opf': opf('') }))
    expect(chapters.map((c) => c.path)).toEqual(['OEBPS/text/iki son.xhtml', 'OEBPS/text/bir.xhtml'])
  })

  it('reads the nested contents of an EPUB 2 book', () => {
    const ncx = `<ncx><navMap><navPoint><navLabel><text>Bir</text></navLabel><content src="text/bir.xhtml"/>
      <navPoint><navLabel><text>Alt</text></navLabel><content src="text/bir.xhtml#alt"/></navPoint></navPoint></navMap></ncx>`
    const { toc } = parseEpub(book({ 'OEBPS/book.opf': opf('<item id="n" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'), 'OEBPS/toc.ncx': ncx }))
    expect(toc).toEqual([
      { title: 'Bir', level: 0, target: 'OEBPS/text/bir.xhtml' },
      { title: 'Alt', level: 1, target: 'OEBPS/text/bir.xhtml#alt' },
    ])
  })

  it('reads the navigation page of an EPUB 3 book', () => {
    const nav = `<html><body><nav epub:type="landmarks"><ol><li><a href="x">Yanlış</a></li></ol></nav>
      <nav epub:type="toc"><ol><li><a href="text/bir.xhtml">Bir</a></li></ol></nav></body></html>`
    const { toc } = parseEpub(book({ 'OEBPS/book.opf': opf('<item id="n" href="nav.xhtml" properties="nav"/>'), 'OEBPS/nav.xhtml': nav }))
    expect(toc.map((t) => t.title)).toEqual(['Bir'])
  })

  it('reports copy protection but accepts scrambled fonts', () => {
    const encryption = (uri: string) => ({ 'OEBPS/book.opf': opf(''), 'META-INF/encryption.xml': `<CipherReference URI="${uri}"/>` })
    expect(() => parseEpub(book(encryption('OEBPS/text/bir.xhtml')))).toThrow(ProtectedBookError)
    expect(parseEpub(book(encryption('OEBPS/font.otf'))).chapters).toHaveLength(2)
  })
})

describe('chapter html', () => {
  it('closes tags that HTML would leave open', () => {
    expect(closeEmptyTags('<a id="x"/>metin<br/><title/>')).toBe('<a id="x"></a>metin<br/><title></title>')
  })

  it('links chapters inside one page', () => {
    const chapters = new Map([['a.xhtml', 3]])
    expect(localHref('a.xhtml#not', chapters)).toBe('#b3-not')
    expect(localHref('a.xhtml', chapters)).toBe('#b3-')
    expect(localHref('b.xhtml', chapters)).toBeNull()
  })
})
