import { Component, Suspense, lazy, useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { resolveFormat, type RendererId, type ViewerParams } from './formats'
import { DocumentLoadError, isLockedPackage, loadConvertedPicture, loadDocumentBytes } from './documentSource'
import { createFallbackPictureFilter } from './rtf/dropFallbackPictures'
import { StatusView } from './components/StatusView'
import { mark } from './timing'
import type { RendererProps } from './renderers/types'

type LoadedRenderer = Exclude<RendererId, 'unsupported'>

const READY_TIMEOUT_MS = 20_000
/** Large files get longer before the loading screen is given up on. */
const READY_TIMEOUT_PER_MB_MS = 1500
const NO_BYTES = new Uint8Array(0)
const HEIF_EXTENSIONS = new Set(['heic', 'heif'])
/** docx, xlsm, ppsx… */
const PACKAGE_EXTENSION = /^(doc|dot|xls|xlt|ppt|pps|pot)[xmb]$/

/** What a renderer receives: PDF reads its own pieces from disk, so a file of any size opens. */
async function loadFor(renderer: RendererId, ext: string, onProgress: (fraction: number) => void): Promise<Uint8Array> {
  if (renderer === 'pdf') return NO_BYTES
  if (HEIF_EXTENSIONS.has(ext)) return loadConvertedPicture()
  const bytes = await loadDocumentBytes({ onProgress, filter: renderer === 'rtf' ? createFallbackPictureFilter().push : undefined })
  if (PACKAGE_EXTENSION.test(ext) && isLockedPackage(bytes)) {
    throw new DocumentLoadError('Dosya parola korumalı. Parolalı Office dosyaları şimdilik açılamıyor; bilgisayarda parolayı kaldırıp yeniden kaydedebilirsin.')
  }
  return bytes
}

// Each renderer is its own chunk so opening one format never downloads another engine.
const RENDERERS: Partial<Record<LoadedRenderer, React.LazyExoticComponent<ComponentType<RendererProps>>>> = {
  docx: lazy(() => import('./renderers/DocxRenderer')),
  doc: lazy(() => import('./renderers/DocRenderer')),
  rtf: lazy(() => import('./renderers/RtfRenderer')),
  odt: lazy(() => import('./renderers/OdtRenderer')),
  ppt: lazy(() => import('./renderers/LegacyPptRenderer')),
  odp: lazy(() => import('./renderers/OdpRenderer')),
  sheet: lazy(() => import('./renderers/SheetRenderer')),
  pdf: lazy(() => import('./renderers/PdfRenderer')),
  pptx: lazy(() => import('./renderers/PptxRenderer')),
  text: lazy(() => import('./renderers/TextRenderer')),
  markdown: lazy(() => import('./renderers/MarkdownRenderer')),
  html: lazy(() => import('./renderers/HtmlRenderer')),
  epub: lazy(() => import('./renderers/EpubRenderer')),
  image: lazy(() => import('./renderers/ImageRenderer')),
}

type LoadState =
  | { status: 'loading'; percent: number }
  | { status: 'ready'; bytes: Uint8Array }
  | { status: 'error'; message: string }

class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <StatusView
          kind="error"
          title="Belge gösterilemedi"
          message="Dosya bozuk olabilir ya da bu belgede desteklenmeyen öğeler var."
        />
      )
    }
    return this.props.children
  }
}

const PREPARING = 'Belge hazırlanıyor…'
const LARGE_BYTES = 10_000_000

export function App({ params }: { params: ViewerParams }) {
  const format = resolveFormat(params.ext)
  const Renderer = format.renderer === 'unsupported' ? undefined : RENDERERS[format.renderer]
  const [state, setState] = useState<LoadState>({ status: 'loading', percent: 0 })
  const [painted, setPainted] = useState(false)
  const markPainted = useCallback(() => {
    mark('painted')
    setPainted(true)
  }, [])

  // Safety net: never leave the skeleton up forever if a renderer fails to signal readiness.
  useEffect(() => {
    if (state.status !== 'ready' || painted) return
    const timer = window.setTimeout(() => {
      mark('ready signal timed out')
      setPainted(true)
    }, READY_TIMEOUT_MS + (state.bytes.byteLength / 1e6) * READY_TIMEOUT_PER_MB_MS)
    return () => window.clearTimeout(timer)
  }, [state, painted])

  useEffect(() => {
    if (!Renderer) return
    let cancelled = false
    mark('fetch start')
    const onProgress = (fraction: number) => {
      const percent = Math.floor(fraction * 100)
      if (!cancelled) setState((now) => (now.status === 'loading' && now.percent !== percent ? { status: 'loading', percent } : now))
    }
    loadFor(format.renderer, params.ext, onProgress)
      .then((bytes) => {
        mark(`fetch done ${bytes.byteLength}B`)
        if (!cancelled) setState({ status: 'ready', bytes })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const message = error instanceof DocumentLoadError ? error.message : 'Dosya okunamadı.'
        setState({ status: 'error', message })
      })
    return () => {
      cancelled = true
    }
  }, [Renderer, format.renderer, params.ext])

  if (!Renderer) {
    return (
      <StatusView
        kind="unsupported"
        title="Bu biçim henüz desteklenmiyor"
        message={`.${params.ext || '?'} dosyaları için menüden "Başka uygulamada aç" seçeneğini kullanabilirsin.`}
      />
    )
  }

  if (state.status === 'error') {
    return <StatusView kind="error" title="Dosya açılamadı" message={state.message} />
  }

  if (state.status === 'loading') {
    const reading = state.percent > 0 && state.percent < 100
    return <StatusView kind="loading" title={reading ? `Belge okunuyor… %${state.percent}` : PREPARING} />
  }
  const large = state.bytes.byteLength > LARGE_BYTES
  const loading = <StatusView kind="loading" title={PREPARING} message={large ? 'Büyük dosya, biraz sürebilir.' : undefined} />

  return (
    <RenderBoundary>
      <div className="stage">
        <Suspense fallback={null}>
          <Renderer
            bytes={state.bytes}
            theme={params.theme}
            name={params.name}
            ext={params.ext}
            onReady={markPainted}
          />
        </Suspense>
        {/* The renderer lays out underneath; the skeleton stays on top until the first page is painted. */}
        {!painted && <div className="stage__overlay">{loading}</div>}
      </div>
    </RenderBoundary>
  )
}
