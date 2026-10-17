// Copies pdf.js runtime data (CMaps, standard fonts, wasm decoders) into public/ so the viewer works offline.
import { cp, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const from = (dir) => fileURLToPath(new URL(`../node_modules/pdfjs-dist/${dir}/`, import.meta.url))
const to = (dir) => fileURLToPath(new URL(`../public/pdfjs/${dir}/`, import.meta.url))

await rm(fileURLToPath(new URL('../public/pdfjs/', import.meta.url)), { recursive: true, force: true })
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp(from(dir), to(dir), { recursive: true })
}
console.info('pdf.js assets copied to public/pdfjs')
