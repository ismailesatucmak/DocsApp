import { useEffect, useRef } from 'react'
import type { SelectedCell } from '../../sheet/useSheetEditing'

interface Props {
  cell: SelectedCell
  /** Sheet name plus reference: the same A1 on another sheet is another cell. */
  cellKey: string
  draft: string
  onDraftChange: (text: string) => void
  /** Store the draft; with `next`, also move one row down (Enter, like Excel). */
  onCommit: (next: boolean) => void
  onClose: () => void
  showFormulaNotice: boolean
}

/** Excel-style formula bar pinned above the sheet tabs (and the keyboard) while editing. */
export function CellEditBar({ cell, cellKey, draft, onDraftChange, onCommit, onClose, showFormulaNotice }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const locked = cell.lockedReason !== null

  useEffect(() => {
    // Selected text, like Excel: typing replaces the value, a tap places the cursor to change it.
    if (locked) return
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.select()
  }, [cellKey, locked])

  return (
    <div className="cell-edit" role="group" aria-label={`${cell.ref} hücresi`}>
      <div className="cell-edit__row">
        <span className="cell-edit__ref" aria-hidden="true">
          {cell.ref}
        </span>
        {locked ? (
          <p className="cell-edit__locked">{cell.lockedReason}</p>
        ) : (
          <input
            ref={inputRef}
            className="cell-edit__input"
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                onCommit(true)
              } else if (e.key === 'Escape') {
                onClose()
              }
            }}
            enterKeyHint="next"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label={`${cell.ref} değeri`}
          />
        )}
        {!locked && (
          <button
            type="button"
            className="cell-edit__button cell-edit__button--primary"
            // Keep the keyboard open: don't move focus away from the input.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onCommit(false)}
            aria-label="Uygula"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6 11-11-1.4-1.4z" fill="currentColor" />
            </svg>
          </button>
        )}
        <button type="button" className="cell-edit__button" onClick={onClose} aria-label="Vazgeç">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor" />
          </svg>
        </button>
      </div>
      {showFormulaNotice && <p className="cell-edit__notice">Formül sonuçları dosya Excel'de açılınca güncellenir.</p>}
    </div>
  )
}
