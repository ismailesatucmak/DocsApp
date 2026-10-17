import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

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
        if (url.pathname !== '/doc/current') return next()
        try {
          res.setHeader('Cache-Control', 'no-store')
          res.end(await readFile(SAMPLES_DIR + current))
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
