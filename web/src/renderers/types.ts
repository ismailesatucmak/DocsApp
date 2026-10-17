import type { Theme } from '../formats'

export interface RendererProps {
  bytes: Uint8Array
  theme: Theme
  name: string
  /** Called once the first page is painted; the host hides its loading skeleton then. */
  onReady: () => void
}
