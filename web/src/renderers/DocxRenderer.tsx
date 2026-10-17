import { useCallback, useEffect, useRef, useState } from 'react'
import { DocxEditor, useDocxEditor, useFonts } from '@docx-editor.dev/react'
import { packagedFonts } from '@docx-editor.dev/fonts'
import '@docx-editor.dev/core/styles/editor.css'
import { mark } from '../timing'
import { isUserEdit, looksLikeDocx, type ChangeLike } from '../editing/editing'
import { postDocument, postEvent, registerViewerApi } from '../editing/bridge'
import { MobileToolbar } from './docx/MobileToolbar'
import type { RendererProps } from './types'

const FIT_PAGE_WIDTH = { type: 'fit', fit: 'pageWidth' } as const
const PAGE_SELECTOR = '.docx-page'

/** Resolves on the first frame after a page element exists inside [root]. */
function whenFirstPagePainted(root: HTMLElement, done: () => void): () => void {
  let frame = 0
  const finish = () => {
    observer.disconnect()
    frame = requestAnimationFrame(() => (frame = requestAnimationFrame(done)))
  }
  const observer = new MutationObserver(() => {
    if (root.querySelector(PAGE_SELECTOR)) finish()
  })
  if (root.querySelector(PAGE_SELECTOR)) finish()
  else observer.observe(root, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
}

/** Lives inside the editor root so it can reach the editor instance for saving. */
function HostBridge({ setEditing, clearDirty }: { setEditing: (on: boolean) => void; clearDirty: () => void }) {
  const editor = useDocxEditor()
  const editorRef = useRef(editor)
  editorRef.current = editor

  useEffect(
    () =>
      registerViewerApi({
        setEditing: (on) => {
          setEditing(on)
          postEvent({ type: 'editing', editing: on })
        },
        requestSave: () => {
          const current = editorRef.current
          if (!current) return postEvent({ type: 'saveFailed', reason: 'editor-not-ready' })
          current
            .save()
            .then((buffer) => {
              const bytes = buffer ? new Uint8Array(buffer) : new Uint8Array()
              if (!looksLikeDocx(bytes)) return postEvent({ type: 'saveFailed', reason: 'invalid-output' })
              mark(`docx saved ${bytes.byteLength}B`)
              postDocument(bytes)
            })
            // Typed rejections (e.g. "composition-active" while the keyboard is mid-word) carry a code.
            .catch((error: unknown) => {
              const code = (error as { code?: unknown } | null)?.code
              postEvent({ type: 'saveFailed', reason: typeof code === 'string' ? code : String(error) })
            })
        },
        markSaved: clearDirty,
      }),
    [setEditing, clearDirty],
  )
  return null
}

export default function DocxRenderer({ bytes, onReady }: RendererProps) {
  // Bundled metric-compatible substitutes (Calibri, Cambria, Times…) so line and page breaks match Word.
  // They ship inside the APK; no font is ever fetched from the network.
  const fonts = useFonts(packagedFonts())
  const rootRef = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState(false)
  const editingRef = useRef(false)
  editingRef.current = editing
  const dirtyRef = useRef(false)

  const setDirty = useCallback((dirty: boolean) => {
    if (dirtyRef.current === dirty) return
    dirtyRef.current = dirty
    postEvent({ type: 'dirty', dirty })
  }, [])
  const clearDirty = useCallback(() => setDirty(false), [setDirty])

  const handleChange = useCallback(
    (change: ChangeLike) => {
      if (editingRef.current && isUserEdit(change)) setDirty(true)
    },
    [setDirty],
  )

  const handleReady = useCallback(() => {
    mark('docx editor ready')
    const root = rootRef.current
    if (!root) return onReady()
    whenFirstPagePainted(root, () => {
      mark('docx first page painted')
      onReady()
    })
  }, [onReady])

  return (
    <div className={`renderer renderer--docx${editing ? ' is-editing' : ''}`} ref={rootRef}>
      <DocxEditor.Root
        document={bytes}
        fonts={fonts}
        mode={editing ? 'edit' : 'view'}
        zoomMode={FIT_PAGE_WIDTH}
        onReady={handleReady}
        onChange={handleChange}
      >
        <HostBridge setEditing={setEditing} clearDirty={clearDirty} />
        <DocxEditor.Viewport>
          <DocxEditor.Content />
        </DocxEditor.Viewport>
        {editing && <MobileToolbar />}
      </DocxEditor.Root>
    </div>
  )
}
