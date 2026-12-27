import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PartBar } from '../components/PartBar'
import { StatusView } from '../components/StatusView'
import { chunkRows, DEFAULT_ROW_PX, type RowChunk } from '../sheet/rowWindow'
import { MAX_COLS, type SheetModel } from '../sheet/sheetModel'
import { parseWorkbook, type ParsedWorkbook } from '../sheet/parseWorkbook'
import { useSheetEditing, type CellPosition } from '../sheet/useSheetEditing'
import { mark } from '../timing'
import { partOf, splitParts } from '../zoom/parts'
import { usePinchZoom } from '../zoom/usePinchZoom'
import { CellEditBar } from './sheet/CellEditBar'
import { SheetTable } from './sheet/SheetTable'
import type { RowLocator } from './sheet/useRowWindow'
import { printableRows, useSheetReader } from './sheet/useSheetReader'
import type { RendererProps } from './types'
import './sheet.css'

// Wait for the keyboard to finish resizing the WebView before revealing the selected cell.
const KEYBOARD_SETTLE_MS = 350

type ParseState = { status: 'parsing' } | ({ status: 'ready' } & ParsedWorkbook) | { status: 'error' }

export const truncationNotice = (sheet: Pick<SheetModel, 'colsTruncated'>): string | null =>
  sheet.colsTruncated ? `Geniş tablo: ilk ${MAX_COLS} sütun gösteriliyor.` : null

/** The row below [row] that isn't hidden, or [row] itself at the end of the sheet. */
export function nextVisibleRow(sheet: Pick<SheetModel, 'rows' | 'hiddenRows'>, row: number): number {
  for (let r = row + 1; r < sheet.rows.length; r++) if (!sheet.hiddenRows?.has(r)) return r
  return row
}

/** Keeps the selected cell visible when it changes and when the keyboard resizes the page. */
function useRevealSelected(scrollerRef: React.RefObject<HTMLDivElement | null>, selected: CellPosition | null) {
  useEffect(() => {
    if (!selected) return
    const reveal = () =>
      scrollerRef.current
        ?.querySelector(`tr[data-row="${selected.row}"] td[data-col="${selected.col}"]`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const timer = window.setTimeout(reveal, KEYBOARD_SETTLE_MS)
    window.addEventListener('resize', reveal)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', reveal)
    }
  }, [scrollerRef, selected])
}

const rowRange = (chunks: readonly RowChunk[], total: number) => {
  const number = (n: number) => n.toLocaleString('tr-TR')
  return chunks.length ? `Satır ${number(chunks[0].start + 1)}–${number(chunks[chunks.length - 1].end)} / ${number(total)}` : ''
}

/** A sheet's rows in chunks, and the chunks in parts the browser can lay out. */
function layoutOf(sheet: SheetModel) {
  const chunks = chunkRows(sheet.rows.length, sheet.colWidths.length, sheet.rowSpans, (r) =>
    sheet.hiddenRows?.has(r) ? 0 : Math.max(sheet.rowHeights?.[r] ?? 0, DEFAULT_ROW_PX),
  )
  return { chunks, parts: splitParts(chunks.map((chunk) => chunk.height)) }
}

function SheetView({ bytes, parsed }: { bytes: Uint8Array; parsed: ParsedWorkbook }) {
  const [active, setActive] = useState(0)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<HTMLDivElement>(null)
  const sheet = parsed.sheets[Math.min(active, parsed.sheets.length - 1)]
  const { chunks, parts } = useMemo(() => layoutOf(sheet), [sheet])
  const [part, setPart] = useState(0)
  const shownChunks = useMemo(() => chunks.slice(parts[part], parts[part + 1]), [chunks, parts, part])
  const changePart = (next: number) => {
    setPart(next)
    scrollerRef.current?.scrollTo({ top: 0 })
  }
  // Starts at 100%; pinch or − zooms out until the whole table width is visible.
  usePinchZoom({ scrollerRef, stageRef, contentRef: zoomRef, layout: 'natural', layoutKey: `${active}:${part}` })
  const { editing, overrides, selected, select, commit, flushRef, setDraftChanged } = useSheetEditing({
    bytes,
    excel: parsed.excel,
    sheet,
  })
  const locatorRef = useRef<RowLocator>(null)
  const { printing } = useSheetReader({
    sheets: parsed.sheets,
    active,
    edits: overrides,
    scrollerRef,
    showRow: (index, row) => {
      const target = index === active ? { chunks, parts } : layoutOf(parsed.sheets[index])
      setActive(index)
      setPart(partOf(target.parts, Math.max(0, target.chunks.findIndex((chunk) => row < chunk.end))))
    },
    offsetOf: (row) => locatorRef.current?.offsetOf(row) ?? 0,
  })
  const printLimit = printableRows(sheet.colWidths.length)
  const partRows = shownChunks.reduce((rows, chunk) => rows + chunk.end - chunk.start, 0)
  // The draft belongs to one cell; a new selection starts from that cell's value in the same render,
  // so the edit box can select it on focus.
  const [typed, setTyped] = useState<{ key: string; text: string } | null>(null)
  const draftKey = selected ? `${sheet.name}!${selected.ref}` : null
  const draft = typed && typed.key === draftKey ? typed.text : (selected?.initial ?? '')
  const setDraft = useCallback((text: string) => draftKey && setTyped({ key: draftKey, text }), [draftKey])
  useRevealSelected(scrollerRef, selected)

  const commitDraft = useCallback(() => {
    if (selected && !selected.lockedReason && draft !== selected.initial) commit(draft)
    setTyped(null)
  }, [selected, draft, commit])

  // Saving or finishing editing first takes what is still in the edit box.
  useEffect(() => {
    flushRef.current = commitDraft
  }, [flushRef, commitDraft])
  const draftChanged = !!selected && !selected.lockedReason && draft !== selected.initial
  useEffect(() => setDraftChanged(draftChanged), [draftChanged, setDraftChanged])

  // ✕ and Escape drop what was typed into the cell.
  const cancel = useCallback(() => {
    setTyped(null)
    select(null)
  }, [select])

  // Tapping another cell keeps what was typed, like Excel.
  const handleCellTap = useCallback(
    (pos: CellPosition) => {
      commitDraft()
      select(pos)
    },
    [commitDraft, select],
  )

  const handleCommit = useCallback(
    (next: boolean) => {
      commitDraft()
      if (next && selected) select({ row: nextVisibleRow(sheet, selected.row), col: selected.col })
    },
    [commitDraft, selected, select, sheet],
  )

  const notice =
    truncationNotice(sheet) ??
    (parsed.staleFormulas && sheet.hasFormulas ? 'Formül sonuçları eski olabilir; dosya Excel\'de açılınca güncellenir.' : null)
  const edited = overrides.get(sheet.name)
  const hasEdits = [...overrides.values()].some((rows) => rows.size > 0)
  return (
    <div className="renderer sheet">
      {notice && (
        <p className="sheet__notice" role="note">
          {notice}
        </p>
      )}
      {printing && partRows > printLimit && (
        <p className="print-note">Tablo uzun olduğu için yalnızca ilk {printLimit.toLocaleString('tr-TR')} satır yazdırıldı.</p>
      )}
      <PartBar label={rowRange(shownChunks, sheet.rows.length)} part={part} count={parts.length} onChange={changePart} />
      <div className="sheet__scroller" ref={scrollerRef}>
        <div className="sheet__stage" ref={stageRef}>
          <div className="sheet__zoom" ref={zoomRef}>
            <SheetTable
              key={`${active}:${part}`}
              sheet={sheet}
              chunks={shownChunks}
              scrollerRef={scrollerRef}
              edited={edited}
              selected={editing ? selected : null}
              onCellTap={editing ? handleCellTap : undefined}
              locatorRef={locatorRef}
              drawRows={printing ? printLimit : undefined}
            />
          </div>
        </div>
      </div>
      {editing && !selected && <p className="cell-edit__hint">Düzenlemek için bir hücreye dokunun.</p>}
      {editing && selected && (
        <CellEditBar
          cell={selected}
          cellKey={draftKey ?? selected.ref}
          draft={draft}
          onDraftChange={setDraft}
          onCommit={handleCommit}
          onClose={cancel}
          showFormulaNotice={hasEdits && parsed.sheets.some((s) => s.hasFormulas)}
        />
      )}
      {parsed.sheets.length > 1 && (
        <nav className="sheet__tabs" aria-label="Sayfalar">
          {parsed.sheets.map((s, i) => (
            <button
              key={s.name + i}
              type="button"
              className="sheet__tab"
              aria-current={i === active ? 'page' : undefined}
              onClick={() => {
                commitDraft()
                setActive(i)
                changePart(0)
              }}
            >
              {s.name}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

export default function SheetRenderer({ bytes, ext, onReady }: RendererProps) {
  const [state, setState] = useState<ParseState>({ status: 'parsing' })

  useEffect(() => {
    let cancelled = false
    mark('sheet parse start')
    parseWorkbook(bytes, ext)
      .then((parsed) => {
        mark(`sheet parsed (${parsed.sheets.length} sheets)`)
        if (!cancelled) setState({ status: 'ready', ...parsed })
      })
      .catch(() => !cancelled && setState({ status: 'error' }))
    return () => {
      cancelled = true
    }
  }, [bytes, ext])

  useEffect(() => {
    if (state.status !== 'parsing') requestAnimationFrame(() => onReady())
  }, [state.status, onReady])

  if (state.status === 'parsing') return null
  if (state.status === 'error' || state.sheets.length === 0) {
    return <StatusView kind="error" title="Tablo okunamadı" message="Dosya bozuk ya da parola korumalı olabilir." />
  }
  return <SheetView bytes={bytes} parsed={state} />
}
