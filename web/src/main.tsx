import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { parseViewerParams } from './formats'
import { enableTiming, mark } from './timing'
import './styles/tokens.css'
import './styles/renderer.css'

const params = parseViewerParams(window.location.search)
document.documentElement.dataset.theme = params.theme
enableTiming(params.debug)
mark('bundle start')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App params={params} />
  </StrictMode>,
)
