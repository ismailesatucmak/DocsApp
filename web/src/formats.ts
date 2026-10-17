export type FormatFamily = 'word' | 'sheet' | 'slides' | 'pdf' | 'text' | 'other'
export type RendererId = 'docx' | 'sheet' | 'pptx' | 'pdf' | 'text' | 'unsupported'
export type Theme = 'light' | 'dark'

export interface FormatInfo {
  family: FormatFamily
  renderer: RendererId
}

export interface ViewerParams {
  ext: string
  name: string
  theme: Theme
  debug: boolean
}

const FORMATS: Readonly<Record<string, FormatInfo>> = {
  docx: { family: 'word', renderer: 'docx' },
  doc: { family: 'word', renderer: 'unsupported' },
  odt: { family: 'word', renderer: 'unsupported' },
  rtf: { family: 'word', renderer: 'unsupported' },
  xlsx: { family: 'sheet', renderer: 'sheet' },
  xls: { family: 'sheet', renderer: 'sheet' },
  ods: { family: 'sheet', renderer: 'sheet' },
  csv: { family: 'sheet', renderer: 'sheet' },
  pptx: { family: 'slides', renderer: 'pptx' },
  ppt: { family: 'slides', renderer: 'unsupported' },
  odp: { family: 'slides', renderer: 'unsupported' },
  pdf: { family: 'pdf', renderer: 'pdf' },
  txt: { family: 'text', renderer: 'text' },
  md: { family: 'text', renderer: 'text' },
  json: { family: 'text', renderer: 'text' },
  xml: { family: 'text', renderer: 'text' },
  log: { family: 'text', renderer: 'text' },
}

const UNKNOWN: FormatInfo = { family: 'other', renderer: 'unsupported' }

export function resolveFormat(extension: string): FormatInfo {
  const key = extension.trim().toLowerCase().replace(/^\./, '')
  return FORMATS[key] ?? UNKNOWN
}

export function parseViewerParams(search: string): ViewerParams {
  const query = new URLSearchParams(search)
  const theme: Theme = query.get('theme') === 'dark' ? 'dark' : 'light'
  return {
    ext: (query.get('type') ?? '').toLowerCase(),
    name: query.get('name') ?? '',
    theme,
    debug: query.get('debug') === '1',
  }
}
