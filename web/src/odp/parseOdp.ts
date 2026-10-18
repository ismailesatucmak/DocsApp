import { strFromU8, unzipSync } from 'fflate'

/** A simplified, text-first view of one OpenDocument presentation slide. */
export interface OdpSlide {
  title: string
  lines: string[]
  images: string[]
  tables: string[][][]
}

// ODF producers (LibreOffice, PowerPoint) use the standard prefixes; qualified names work in every DOM,
// while namespace-aware lookups are unreliable in some XML DOM implementations.
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml' }

const all = (root: Element | Document, name: string): Element[] => [...root.getElementsByTagName(name)]

/** Text of an element with ODF spacing elements (text:s, text:tab, text:line-break) expanded. */
function textOf(node: Node): string {
  let out = ''
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) out += child.textContent ?? ''
    else if (child.nodeType === 1) {
      const el = child as Element
      if (el.nodeName === 'text:s') out += ' '.repeat(Number(el.getAttribute('text:c') ?? 1) || 1)
      else if (el.nodeName === 'text:tab') out += '\t'
      else if (el.nodeName === 'text:line-break') out += '\n'
      else out += textOf(el)
    }
  })
  return out
}

function insideTable(el: Element): boolean {
  for (let p = el.parentElement; p; p = p.parentElement) if (p.nodeName === 'table:table') return true
  return false
}

function paragraphs(root: Element): string[] {
  return [...all(root, 'text:p'), ...all(root, 'text:h')]
    .filter((p) => !insideTable(p))
    .map((p) => textOf(p).trim())
    .filter(Boolean)
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export function parseOdp(bytes: Uint8Array): OdpSlide[] {
  const files = unzipSync(bytes)
  const content = files['content.xml']
  if (!content) throw new Error('content.xml missing: not an OpenDocument presentation')
  const doc = new DOMParser().parseFromString(strFromU8(content), 'application/xml')

  return all(doc, 'draw:page').map((page) => {
    const frames = all(page, 'draw:frame')
    const titleFrame = frames.find((f) => f.getAttribute('presentation:class') === 'title')
    const title = titleFrame ? paragraphs(titleFrame).join(' ') : ''

    const lines: string[] = []
    const images: string[] = []
    const tables: string[][][] = []
    for (const frame of frames) {
      if (frame === titleFrame) continue
      const table = all(frame, 'table:table')[0]
      if (table) {
        tables.push(all(table, 'table:table-row').map((row) => all(row, 'table:table-cell').map((cell) => textOf(cell).trim())))
        continue
      }
      const href = all(frame, 'draw:image')[0]?.getAttribute('xlink:href')
      const picture = href ? files[href] : undefined
      if (href && picture) {
        const mime = MIME[href.split('.').pop()?.toLowerCase() ?? '']
        if (mime) images.push(`data:${mime};base64,${toBase64(picture)}`)
        continue
      }
      lines.push(...paragraphs(frame))
    }
    return { title: title || page.getAttribute('draw:name') || '', lines, images, tables }
  })
}
