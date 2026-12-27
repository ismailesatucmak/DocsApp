import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

// The bundle is served by WebViewAssetLoader at https://appassets.androidplatform.net/viewer/
const OUT_DIR = fileURLToPath(new URL('../app/src/main/assets/viewer', import.meta.url))
const SAMPLES_DIR = fileURLToPath(new URL('../samples/', import.meta.url))

/**
 * Dev-only stand-in for the native DocumentPathHandler: open
 * http://localhost:5173/?type=xlsx&sample=satislar.xlsx and `/doc/current` serves samples/satislar.xlsx.
 */
function sampleDocuments(): Plugin {
  let current = ''
  return {
    name: 'docsapp-sample-documents',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const sample = url.searchParams.get('sample')
        // Allow "local/<file>" (git-ignored private samples) but never escape the samples dir.
        if (sample) current = sample.startsWith('local/') ? `local/${basename(sample)}` : basename(sample)
        // Dev-only: saved bytes from the editor land in samples/local/roundtrip/ for fidelity checks.
        if (url.pathname === '/dev/save' && req.method === 'POST') {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const target = `${SAMPLES_DIR}local/roundtrip/${basename(url.searchParams.get('name') ?? 'saved.docx')}`
          await mkdir(dirname(target), { recursive: true })
          await writeFile(target, Buffer.concat(chunks))
          res.end(target)
          return
        }
        if (!url.pathname.startsWith('/doc/')) return next()
        try {
          res.setHeader('Cache-Control', 'no-store')
          const file = await readFile(SAMPLES_DIR + current)
          const range = /^\/doc\/range\/(\d+)\/(\d+)$/.exec(url.pathname)
          if (range) res.end(file.subarray(Number(range[1]), Number(range[2])))
          else res.end(url.pathname === '/doc/size' ? String(file.byteLength) : file)
        } catch {
          res.statusCode = 404
          res.end()
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), sampleDocuments()],
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
    target: 'chrome110',
    chunkSizeWarningLimit: 4500,
  },
})
