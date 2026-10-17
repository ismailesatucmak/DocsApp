import type { ReactNode, SyntheticEvent } from 'react'
import { useEditorCommand } from '@docx-editor.dev/react'
import './toolbar.css'

type CommandId =
  | 'history.undo'
  | 'history.redo'
  | 'text.bold'
  | 'text.italic'
  | 'text.underline'
  | 'list.bullet'
  | 'list.numbered'

// Toolbar presses must not move the document caret or close the soft keyboard.
const keepCaret = (event: SyntheticEvent) => event.preventDefault()

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d={d} />
  </svg>
)

const ICONS = {
  undo: icon('M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62A7.9 7.9 0 0 1 12.5 10.5c3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8Z'),
  redo: icon('M18.4 10.6C16.55 9 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16a8 8 0 0 1 7.6-5.5c1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6Z'),
  bullet: icon('M4 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm0-6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm0 12a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM7 19h14v-2H7v2Zm0-6h14v-2H7v2Zm0-8v2h14V5H7Z'),
  numbered: icon('M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1Zm1-9h1V4H2v1h1v3Zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1Zm5-6v2h14V5H7Zm0 14h14v-2H7v2Zm0-6h14v-2H7v2Z'),
}

function ToolButton({ id, label, children }: { id: CommandId; label: string; children: ReactNode }) {
  const command = useEditorCommand(id)
  return (
    <button
      type="button"
      className="tool"
      aria-label={label}
      aria-pressed={command.isActive || undefined}
      disabled={!command.isEnabled}
      onPointerDown={keepCaret}
      onMouseDown={keepCaret}
      onClick={() => command.execute()}
    >
      {children}
    </button>
  )
}

export function MobileToolbar() {
  return (
    <div className="mobile-toolbar" role="toolbar" aria-label="Biçimlendirme">
      <ToolButton id="history.undo" label="Geri al">{ICONS.undo}</ToolButton>
      <ToolButton id="history.redo" label="Yinele">{ICONS.redo}</ToolButton>
      <span className="mobile-toolbar__sep" aria-hidden="true" />
      <ToolButton id="text.bold" label="Kalın"><b className="glyph">K</b></ToolButton>
      <ToolButton id="text.italic" label="İtalik"><i className="glyph glyph--serif">T</i></ToolButton>
      <ToolButton id="text.underline" label="Altı çizili"><u className="glyph">A</u></ToolButton>
      <span className="mobile-toolbar__sep" aria-hidden="true" />
      <ToolButton id="list.bullet" label="Madde işaretli liste">{ICONS.bullet}</ToolButton>
      <ToolButton id="list.numbered" label="Numaralı liste">{ICONS.numbered}</ToolButton>
    </div>
  )
}
