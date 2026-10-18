// Copies runtime assets that must be served as plain files (not bundled) into public/ for offline use:
//  - pdf.js: CMaps, standard fonts and wasm decoders
//  - @file-viewer/ppt: the unmodified proprietary runtime with its LICENSE and NOTICE (license forbids changes)
import { cp, rm, mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

await rm(root('public/pdfjs/'), { recursive: true, force: true })
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp(root(`node_modules/pdfjs-dist/${dir}/`), root(`public/pdfjs/${dir}/`), { recursive: true })
}

const ppt = JSON.parse(await readFile(root('node_modules/@file-viewer/ppt/package.json'), 'utf8'))
const pptTarget = `public/vendor/file-viewer/ppt/${ppt.version}/`
await rm(root('public/vendor/file-viewer/ppt/'), { recursive: true, force: true })
await mkdir(root(pptTarget), { recursive: true })
// The runtime verifies the 16 MB CJK font pack at startup and refuses to render without it.
const pptFiles = ['index.mjs', 'worker.mjs', 'frame-cache.mjs', 'ppt-native.wasm', 'ppt-font-cjk.otf', 'manifest.json', 'LICENSE', 'NOTICE']
for (const file of pptFiles) {
  await cp(root(`node_modules/@file-viewer/ppt/${file}`), root(`${pptTarget}${file}`))
}
console.info(`runtime assets copied (pdf.js, @file-viewer/ppt ${ppt.version})`)
