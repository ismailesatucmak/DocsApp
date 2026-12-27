import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

const STYLES_PATH = 'xl/styles.xml'

// `<strike val="false"/>`, `<b val="0"></b>`, `<u val="none"/>`: a font property that is present but off.
const SWITCHED_OFF =
  /<(b|i|strike|outline|shadow|condense|extend)\s+val="(?:0|false|off)"\s*(?:\/>|>\s*<\/\1>)|<u\s+val="none"\s*(?:\/>|>\s*<\/u>)/g

export const normalizeStylesXml = (xml: string): string => xml.replace(SWITCHED_OFF, '')

/**
 * ExcelJS reads a font flag as "on" whenever its element exists and ignores `val="false"`, so reports that spell
 * out every flag (JasperReports exports do) came out bold, italic, underlined and struck through.
 * Returns [bytes] itself when there is nothing to fix. The result is for reading only: saves patch the original.
 */
export function normalizeStyles(bytes: Uint8Array): Uint8Array {
  const styles = unzipSync(bytes, { filter: (file) => file.name === STYLES_PATH })[STYLES_PATH]
  if (!styles) return bytes
  const xml = strFromU8(styles)
  const normalized = normalizeStylesXml(xml)
  if (normalized === xml) return bytes
  return zipSync({ ...unzipSync(bytes), [STYLES_PATH]: strToU8(normalized) }, { level: 0 })
}
