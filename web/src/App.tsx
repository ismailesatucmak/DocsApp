import { Component, Suspense, lazy, useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { resolveFormat, type RendererId, type ViewerParams } from './formats'
import { DocumentLoadError, loadDocumentBytes } from './documentSource'
import { StatusView } from './components/StatusView'
import { mark } from './timing'
import type { RendererProps } from './renderers/types'

type LoadedRenderer = Exclude<RendererId, 'unsupported'>

const READY_TIMEOUT_MS = 20_000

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
}

type LoadState =
  | { status: 'loading' }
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

export function App({ params }: { params: ViewerParams }) {
  const format = resolveFormat(params.ext)
  const Renderer = format.renderer === 'unsupported' ? undefined : RENDERERS[format.renderer]
  const [state, setState] = useState<LoadState>({ status: 'loading' })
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
    }, READY_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [state.status, painted])

  useEffect(() => {
    if (!Renderer) return
    let cancelled = false
    mark('fetch start')
    loadDocumentBytes()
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
  }, [Renderer])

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

  const loading = <StatusView kind="loading" title="Belge hazırlanıyor…" />
  if (state.status === 'loading') return loading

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
