import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// The bundle is served by WebViewAssetLoader at https://appassets.androidplatform.net/viewer/
const OUT_DIR = fileURLToPath(new URL('../app/src/main/assets/viewer', import.meta.url))

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
    target: 'chrome110',
    chunkSizeWarningLimit: 4000,
  },
})
