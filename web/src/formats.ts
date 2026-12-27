export type FormatFamily = 'word' | 'sheet' | 'slides' | 'pdf' | 'book' | 'image' | 'text' | 'other'
export type RendererId =
  | 'docx'
  | 'doc'
  | 'rtf'
  | 'odt'
  | 'sheet'
  | 'pptx'
  | 'ppt'
  | 'odp'
  | 'pdf'
  | 'text'
  | 'markdown'
  | 'html'
  | 'epub'
  | 'image'
  | 'unsupported'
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
  /** Pages shown light on dark. */
  night: boolean
}

const every = (extensions: string, family: FormatFamily, renderer: RendererId): Record<string, FormatInfo> =>
  Object.fromEntries(extensions.split(' ').map((extension) => [extension, { family, renderer }]))

/** Keep in step with DocumentFormat.kt. */
const FORMATS: Readonly<Record<string, FormatInfo>> = {
  // Templates, slide shows and files with macros: the same packages under another name.
  ...every('docm dotx dotm', 'word', 'docx'),
  ...every('dot', 'word', 'doc'),
  ...every('xlsm xltx xltm xlsb xlt tsv', 'sheet', 'sheet'),
  ...every('pptm ppsx ppsm potx potm', 'slides', 'pptx'),
  ...every('pps pot', 'slides', 'ppt'),
  ...every('md markdown', 'text', 'markdown'),
  ...every('html htm xhtml', 'text', 'html'),
  ...every('epub', 'book', 'epub'),
  ...every('jpg jpeg jfif png webp gif bmp svg ico avif heic heif', 'image', 'image'),
  ...every('ini cfg conf properties yaml yml toml env srt vtt tex sql diff patch', 'text', 'text'),
  ...every('css js mjs ts tsx jsx java kt py c h cpp hpp cs go rs php rb sh bat ps1 gradle ino', 'text', 'text'),
  docx: { family: 'word', renderer: 'docx' },
  doc: { family: 'word', renderer: 'doc' },
  odt: { family: 'word', renderer: 'odt' },
  rtf: { family: 'word', renderer: 'rtf' },
  xlsx: { family: 'sheet', renderer: 'sheet' },
  xls: { family: 'sheet', renderer: 'sheet' },
  ods: { family: 'sheet', renderer: 'sheet' },
  csv: { family: 'sheet', renderer: 'sheet' },
  pptx: { family: 'slides', renderer: 'pptx' },
  ppt: { family: 'slides', renderer: 'ppt' },
  odp: { family: 'slides', renderer: 'odp' },
  pdf: { family: 'pdf', renderer: 'pdf' },
  txt: { family: 'text', renderer: 'text' },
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
    night: query.get('night') === '1',
  }
}
