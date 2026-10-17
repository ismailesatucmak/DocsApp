// Native side streams the opened file at this path (see DocumentPathHandler.kt).
export const DOCUMENT_URL = '/doc/current'

export class DocumentLoadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DocumentLoadError'
  }
}

export async function loadDocumentBytes(url: string = DOCUMENT_URL): Promise<Uint8Array> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store' })
  } catch {
    throw new DocumentLoadError('Dosya okunamadı.')
  }
  if (!response.ok) {
    throw new DocumentLoadError(
      response.status === 404 ? 'Dosya bulunamadı veya erişim izni yok.' : 'Dosya okunamadı.',
    )
  }
  return new Uint8Array(await response.arrayBuffer())
}
