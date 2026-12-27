import { toBase64 } from './editing'

/**
 * Channel to the Android host. Registered natively with WebViewCompat.addWebMessageListener and
 * restricted to the app's asset origin. Strings carry JSON events; document bytes go as an
 * ArrayBuffer when the WebView supports it (`binary=1` in the URL), otherwise as base64 JSON.
 */
interface NativeChannel {
  postMessage(message: string | ArrayBuffer): void
}

export type HostEvent =
  | { type: 'editing'; editing: boolean }
  | { type: 'dirty'; dirty: boolean }
  | { type: 'saveFailed'; reason: string }
  /** This file can only be viewed, although its format is editable (very large workbooks). */
  | { type: 'viewOnly' }

/** What the host can call through evaluateJavascript. */
export interface ViewerApi {
  setEditing(editing: boolean): void
  requestSave(): void
  markSaved(): void
}

declare global {
  interface Window {
    docsappBridge?: NativeChannel
    __docsapp?: ViewerApi
  }
}

// Read on use, not on import: renderer modules are also imported by node tests without a window.
const binarySupported = () => new URLSearchParams(window.location.search).get('binary') === '1'

export function postEvent(event: HostEvent): void {
  window.docsappBridge?.postMessage(JSON.stringify(event))
}

export function postDocument(bytes: Uint8Array): void {
  const channel = window.docsappBridge
  if (!channel) return
  if (binarySupported()) {
    channel.postMessage(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  } else {
    channel.postMessage(JSON.stringify({ type: 'bytes', base64: toBase64(bytes) }))
  }
}

export function registerViewerApi(api: ViewerApi): () => void {
  window.__docsapp = api
  return () => {
    if (window.__docsapp === api) delete window.__docsapp
  }
}

export const hasHost = (): boolean => window.docsappBridge !== undefined
