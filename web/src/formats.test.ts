import { describe, expect, it } from 'vitest'
import { resolveFormat, parseViewerParams } from './formats'

describe('resolveFormat', () => {
  it('maps word extensions to docx renderer', () => {
    expect(resolveFormat('docx')).toEqual({ family: 'word', renderer: 'docx' })
  })

  it('is case-insensitive and tolerates a leading dot', () => {
    expect(resolveFormat('.PDF')).toEqual({ family: 'pdf', renderer: 'pdf' })
  })

  it('routes legacy and OpenDocument formats to their own renderers', () => {
    expect(resolveFormat('doc')).toEqual({ family: 'word', renderer: 'doc' })
    expect(resolveFormat('rtf')).toEqual({ family: 'word', renderer: 'rtf' })
    expect(resolveFormat('odt')).toEqual({ family: 'word', renderer: 'odt' })
    expect(resolveFormat('ppt')).toEqual({ family: 'slides', renderer: 'ppt' })
    expect(resolveFormat('odp')).toEqual({ family: 'slides', renderer: 'odp' })
  })

  it('routes legacy xls to the sheet renderer', () => {
    expect(resolveFormat('xls')).toEqual({ family: 'sheet', renderer: 'sheet' })
  })

  it('opens templates, slide shows and macro files with the viewer of their format', () => {
    expect(resolveFormat('docm').renderer).toBe('docx')
    expect(resolveFormat('xltx').renderer).toBe('sheet')
    expect(resolveFormat('ppsx').renderer).toBe('pptx')
    expect(resolveFormat('pps').renderer).toBe('ppt')
  })

  it('knows books, pictures, web pages and Markdown', () => {
    expect(resolveFormat('epub')).toEqual({ family: 'book', renderer: 'epub' })
    expect(resolveFormat('jpg')).toEqual({ family: 'image', renderer: 'image' })
    expect(resolveFormat('htm').renderer).toBe('html')
    expect(resolveFormat('md').renderer).toBe('markdown')
  })

  it('treats unknown extensions as unsupported other', () => {
    expect(resolveFormat('exe')).toEqual({ family: 'other', renderer: 'unsupported' })
  })
})

describe('parseViewerParams', () => {
  it('reads type, name and theme from the query string', () => {
    const params = parseViewerParams('?type=docx&name=Rapor%20v2.docx&theme=dark&debug=1')
    expect(params).toEqual({ ext: 'docx', name: 'Rapor v2.docx', theme: 'dark', debug: true, night: false })
  })

  it('falls back to light theme and empty values when params are missing', () => {
    expect(parseViewerParams('')).toEqual({ ext: '', name: '', theme: 'light', debug: false, night: false })
  })

  it('rejects unexpected theme values', () => {
    expect(parseViewerParams('?theme=<script>').theme).toBe('light')
  })
})
