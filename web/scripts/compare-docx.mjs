// Usage: node scripts/compare-docx.mjs <original.docx> <saved.docx>
// Reports what a save round trip kept or lost: text, paragraphs, tables, images, sections, package parts.
import { readFile } from 'node:fs/promises'
import JSZip from 'jszip'

// '&apos;' and "'" are the same text; compare decoded characters, not serialization choices.
const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

async function summarize(path) {
  const zip = await JSZip.loadAsync(await readFile(path))
  const xml = await zip.file('word/document.xml')?.async('string')
  if (!xml) throw new Error(`${path}: word/document.xml missing`)
  const text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decode(m[1])).join('')
  return {
    parts: Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort(),
    textLength: text.length,
    text,
    paragraphs: (xml.match(/<w:p[\s>]/g) ?? []).length,
    tables: (xml.match(/<w:tbl>/g) ?? []).length,
    images: (xml.match(/<a:blip\b/g) ?? []).length,
    sections: (xml.match(/<w:sectPr\b/g) ?? []).length,
    media: Object.keys(zip.files).filter((f) => f.startsWith('word/media/')).length,
  }
}

const [original, saved] = await Promise.all(process.argv.slice(2, 4).map(summarize))
const keys = ['textLength', 'paragraphs', 'tables', 'images', 'sections', 'media']
let ok = true
for (const key of keys) {
  const same = original[key] === saved[key]
  ok &&= same
  console.log(`${same ? 'OK  ' : 'DIFF'} ${key.padEnd(11)} ${original[key]} -> ${saved[key]}`)
}
const textSame = original.text === saved.text
ok &&= textSame
console.log(`${textSame ? 'OK  ' : 'DIFF'} text content ${textSame ? 'identical' : 'changed'}`)
const missing = original.parts.filter((p) => !saved.parts.includes(p))
const added = saved.parts.filter((p) => !original.parts.includes(p))
console.log(`parts missing after save: ${missing.length ? missing.join(', ') : 'none'}`)
console.log(`parts added by save:      ${added.length ? added.join(', ') : 'none'}`)
console.log(ok ? 'RESULT: content preserved' : 'RESULT: differences found')
