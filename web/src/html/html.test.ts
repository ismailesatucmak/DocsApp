// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { headingId } from '../renderers/MarkdownRenderer'
import { dropOutsidePictures, decodeHtml } from './parseHtml'
import { scopeCss } from './scopeCss'

const latin5 = (text: string) => Uint8Array.from(text, (ch) => ({ ş: 0xfe, ğ: 0xf0, İ: 0xdd })[ch] ?? ch.charCodeAt(0))

describe('decodeHtml', () => {
  it('follows the declared encoding', () => {
    expect(decodeHtml(latin5('<meta charset="iso-8859-9"><p>şağ İ'))).toContain('şağ İ')
  })

  it('guesses when the declared encoding does not exist', () => {
    expect(decodeHtml(new TextEncoder().encode('<meta charset="yok"><p>şağ'))).toContain('şağ')
  })
})

describe('scopeCss', () => {
  it('keeps rules inside the document', () => {
    const css = scopeCss('p, h1 { color: red } body { margin: 4px }', '.doc')
    expect(css).toContain('.doc :is(p, h1)')
    expect(css).toMatch(/^\.doc\{margin/m)
    expect(css).not.toMatch(/^body|^p/m)
  })

  it('starts selectors that name the page at the holder', () => {
    expect(scopeCss('html body p { color: red }', '.doc')).toContain('.doc p{')
    expect(scopeCss('.body-text { color: red }', '.doc')).toContain('.doc :is(.body-text)')
  })

  it('drops the properties the reader decides', () => {
    const css = scopeCss('i { color: black; font-style: italic }', '.doc', (name) => name !== 'color')
    expect(css).toContain('font-style:italic')
    expect(css).not.toContain('black')
  })
})

describe('pictures and headings', () => {
  it('replaces pictures from elsewhere with their description', () => {
    const div = document.createElement('div')
    div.innerHTML = '<img src="https://x/a.png" alt="Şema"><img src="data:image/png;base64,AA">'
    dropOutsidePictures(div)
    expect(div.querySelectorAll('img')).toHaveLength(1)
    expect(div.querySelector('.article__missing')?.textContent).toBe('Şema')
  })

  it('gives headings the ids that links use', () => {
    expect(headingId('Kurulum & Ayarlar (Sürüm 2)')).toBe('kurulum--ayarlar-sürüm-2')
  })
})
