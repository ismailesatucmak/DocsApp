import { strFromU8, unzipSync } from 'fflate'
import aptosRegular from './DocsAppMetricSans-Regular.ttf?url'
import aptosBold from './DocsAppMetricSans-Bold.ttf?url'
import aptosItalic from './DocsAppMetricSans-Italic.ttf?url'
import aptosBoldItalic from './DocsAppMetricSans-BoldItalic.ttf?url'
import aptosDisplayRegular from './DocsAppMetricSansDisplay-Regular.ttf?url'
import aptosDisplayBold from './DocsAppMetricSansDisplay-Bold.ttf?url'
import aptosDisplayItalic from './DocsAppMetricSansDisplay-Italic.ttf?url'
import aptosDisplayBoldItalic from './DocsAppMetricSansDisplay-BoldItalic.ttf?url'
import twcRegular from './DocsAppMetricTwc-Regular.ttf?url'
import twcBold from './DocsAppMetricTwc-Bold.ttf?url'
import twcItalic from './DocsAppMetricTwc-Italic.ttf?url'
import twcBoldItalic from './DocsAppMetricTwc-BoldItalic.ttf?url'
import twcCondensedRegular from './DocsAppMetricTwcCondensed-Regular.ttf?url'
import twcCondensedBold from './DocsAppMetricTwcCondensed-Bold.ttf?url'
import twcCondensedItalic from './DocsAppMetricTwcCondensed-Italic.ttf?url'
import twcCondensedBoldItalic from './DocsAppMetricTwcCondensed-BoldItalic.ttf?url'
// The metric-compatible faces the DOCX editor bundles; Vite emits each file once for both viewers.
import carlitoRegular from '../../node_modules/@docx-editor.dev/fonts/assets/Carlito-Regular.ttf?url'
import carlitoBold from '../../node_modules/@docx-editor.dev/fonts/assets/Carlito-Bold.ttf?url'
import carlitoItalic from '../../node_modules/@docx-editor.dev/fonts/assets/Carlito-Italic.ttf?url'
import carlitoBoldItalic from '../../node_modules/@docx-editor.dev/fonts/assets/Carlito-BoldItalic.ttf?url'
import sansRegular from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSans-Regular.ttf?url'
import sansBold from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSans-Bold.ttf?url'
import sansItalic from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSans-Italic.ttf?url'
import sansBoldItalic from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSans-BoldItalic.ttf?url'
import serifRegular from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSerif-Regular.ttf?url'
import serifBold from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSerif-Bold.ttf?url'
import serifItalic from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSerif-Italic.ttf?url'
import serifBoldItalic from '../../node_modules/@docx-editor.dev/fonts/assets/LiberationSerif-BoldItalic.ttf?url'
import caladeaRegular from '../../node_modules/@docx-editor.dev/fonts/assets/Caladea-Regular.ttf?url'
import caladeaBold from '../../node_modules/@docx-editor.dev/fonts/assets/Caladea-Bold.ttf?url'
import caladeaItalic from '../../node_modules/@docx-editor.dev/fonts/assets/Caladea-Italic.ttf?url'
import caladeaBoldItalic from '../../node_modules/@docx-editor.dev/fonts/assets/Caladea-BoldItalic.ttf?url'

/**
 * Proprietary Office fonts Android does not have, mapped to bundled faces with the same advance widths
 * (see scripts/make-metric-fonts.py and @docx-editor.dev/fonts). Without them text falls back to fonts of
 * other widths and reflows: lines wrap elsewhere and overflow their boxes.
 */

export interface SubstituteFace {
  url: string
  weight: '400' | '700'
  style: 'normal' | 'italic'
}

const faces = (regular: string, bold: string, italic: string, boldItalic: string): SubstituteFace[] => [
  { url: regular, weight: '400', style: 'normal' },
  { url: bold, weight: '700', style: 'normal' },
  { url: italic, weight: '400', style: 'italic' },
  { url: boldItalic, weight: '700', style: 'italic' },
]

export const OFFICE_SUBSTITUTES: Readonly<Record<string, SubstituteFace[]>> = {
  Aptos: faces(aptosRegular, aptosBold, aptosItalic, aptosBoldItalic),
  'Aptos Display': faces(aptosDisplayRegular, aptosDisplayBold, aptosDisplayItalic, aptosDisplayBoldItalic),
  'Tw Cen MT': faces(twcRegular, twcBold, twcItalic, twcBoldItalic),
  'Tw Cen MT Condensed': faces(twcCondensedRegular, twcCondensedBold, twcCondensedItalic, twcCondensedBoldItalic),
  Calibri: faces(carlitoRegular, carlitoBold, carlitoItalic, carlitoBoldItalic),
  Arial: faces(sansRegular, sansBold, sansItalic, sansBoldItalic),
  'Times New Roman': faces(serifRegular, serifBold, serifItalic, serifBoldItalic),
  Cambria: faces(caladeaRegular, caladeaBold, caladeaItalic, caladeaBoldItalic),
}

const LATIN_TYPEFACE = /<a:latin\b[^>]*\btypeface="([^"+][^"]*)"/g
const XML_PART = /^ppt\/(theme|slides|slideLayouts|slideMasters)\/[^/]+\.xml$/

/** Latin typefaces a deck names (theme major/minor fonts and runs), skipping theme references like "+mj-lt". */
export function latinFontsInPptx(bytes: Uint8Array): Set<string> {
  const families = new Set<string>()
  try {
    const files = unzipSync(bytes, { filter: (file) => XML_PART.test(file.name) })
    for (const data of Object.values(files)) {
      for (const [, family] of strFromU8(data).matchAll(LATIN_TYPEFACE)) families.add(family)
    }
  } catch {
    // Not a readable package: the renderer reports the error itself.
  }
  return families
}
