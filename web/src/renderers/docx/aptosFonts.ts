import regular from '../../fonts/DocsAppMetricSans-Regular.ttf?url'
import bold from '../../fonts/DocsAppMetricSans-Bold.ttf?url'
import italic from '../../fonts/DocsAppMetricSans-Italic.ttf?url'
import boldItalic from '../../fonts/DocsAppMetricSans-BoldItalic.ttf?url'
import displayRegular from '../../fonts/DocsAppMetricSansDisplay-Regular.ttf?url'
import displayBold from '../../fonts/DocsAppMetricSansDisplay-Bold.ttf?url'
import displayItalic from '../../fonts/DocsAppMetricSansDisplay-Italic.ttf?url'
import displayBoldItalic from '../../fonts/DocsAppMetricSansDisplay-BoldItalic.ttf?url'

/**
 * Aptos (Word's default since 2023) is proprietary, so Android has no copy. The editor fell back to
 * Carlito, which is ~6% narrower and has shorter lines, so pages held more text than in Word and
 * content from the top of a page moved up to the previous one. "DocsApp Metric Sans" is Liberation Sans
 * re-spaced to Aptos's advance widths, with the line box Word uses for Aptos (scripts/make-metric-fonts.py).
 */

type Style = 'normal' | 'italic'
interface Face {
  url: string
  weight: number
  style: Style
}

const SUBSTITUTE = 'DocsApp Metric Sans'
const DISPLAY_SUBSTITUTE = 'DocsApp Metric Sans Display'

const FACES: Record<string, Face[]> = {
  [SUBSTITUTE]: [
    { url: regular, weight: 400, style: 'normal' },
    { url: bold, weight: 700, style: 'normal' },
    { url: italic, weight: 400, style: 'italic' },
    { url: boldItalic, weight: 700, style: 'italic' },
  ],
  [DISPLAY_SUBSTITUTE]: [
    { url: displayRegular, weight: 400, style: 'normal' },
    { url: displayBold, weight: 700, style: 'normal' },
    { url: displayItalic, weight: 400, style: 'italic' },
    { url: displayBoldItalic, weight: 700, style: 'italic' },
  ],
}

const AUTHORED: Record<string, string> = { Aptos: SUBSTITUTE, 'Aptos Display': DISPLAY_SUBSTITUTE }

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return `sha256:${Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')}`
}

async function loadFace(family: string, face: Face) {
  const response = await fetch(face.url)
  if (!response.ok) throw new Error(`font ${face.url}: HTTP ${response.status}`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  return {
    request: { family, weight: face.weight, style: face.style },
    id: `docsapp:${family}:${face.weight}:${face.style}`,
    bytes,
    hash: await sha256(bytes),
    faceIndex: 0,
  }
}

/** Font configuration fragment for the editor's `fonts`: the substitute bytes plus Aptos → substitute. */
export async function aptosFonts() {
  const sources = await Promise.all(
    Object.entries(FACES).flatMap(([family, faces]) => faces.map((face) => loadFace(family, face))),
  )
  const substitutions = Object.entries(AUTHORED).flatMap(([from, to]) =>
    FACES[to].map(({ weight, style }) => ({
      from: { family: from, weight, style },
      to: { family: to, weight, style },
    })),
  )
  return { sources, substitutions }
}
