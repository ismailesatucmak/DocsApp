import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { StatusView } from '../components/StatusView'
import { MAX_COLS, MAX_ROWS, type CellEdge, type SheetCell, type SheetModel } from '../sheet/sheetModel'
import { parseWorkbook, type ParsedWorkbook } from '../sheet/parseWorkbook'
import { useSheetEditing, type CellPosition } from '../sheet/useSheetEditing'
import { mark } from '../timing'
import { usePinchZoom } from '../zoom/usePinchZoom'
import { CellEditBar } from './sheet/CellEditBar'
import type { RendererProps } from './types'
import './sheet.css'

const INITIAL_ROWS = 200
const ROW_BATCH = 300
const PRELOAD_MARGIN = '0px 0px 800px 0px'
// Wait for the keyboard to finish resizing the WebView before revealing the selected cell.
const KEYBOARD_SETTLE_MS = 350

type ParseState = { status: 'parsing' } | ({ status: 'ready' } & ParsedWorkbook) | { status: 'error' }

function columnLabel(index: number): string {
  let label = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label
  }
  return label
}

/** Black lines follow the text colour so they stay visible in the dark theme, unless the cell has its own fill. */
const edgeCss = (edge: CellEdge | undefined, background: string | undefined) =>
  edge && `${edge.width}px ${edge.line} ${edge.color ?? (background ? '#1c1b19' : 'var(--on-surface)')}`

function cellStyle(cell: SheetCell): CSSProperties | undefined {
  const s = cell.style
  if (!s && !cell.numeric && !cell.edgeRight && !cell.edgeBottom) return undefined
  const decoration = [s?.underline && 'underline', s?.strike && 'line-through'].filter(Boolean).join(' ')
  return {
    fontWeight: s?.bold ? 700 : undefined,
    fontStyle: s?.italic ? 'italic' : undefined,
    textDecoration: decoration || undefined,
    color: s?.color ?? (s?.background ? '#1c1b19' : undefined),
    background: s?.background,
    textAlign: s?.align ?? (cell.numeric ? 'right' : undefined),
    whiteSpace: s?.wrap ? 'pre-wrap' : undefined,
    verticalAlign: s?.verticalAlign,
    borderRight: edgeCss(cell.edgeRight, s?.background),
    borderBottom: edgeCss(cell.edgeBottom, s?.background),
    fontSize: s?.fontSize ? `${Math.round(s.fontSize * 1.333)}px` : undefined,
  }
}

/** Rows are added in batches as the user scrolls: 2000 styled rows at once cost seconds on a phone. */
function useProgressiveRows(total: number) {
  const [shown, setShown] = useState(() => Math.min(total, INITIAL_ROWS))
  const sentinelRef = useRef<HTMLTableRowElement>(null)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || shown >= total) return
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setShown((n) => Math.min(total, n + ROW_BATCH)),
      // The margin only counts for the scroller itself; with the default root rows would load on arrival.
      { root: sentinel.closest('.sheet__scroller'), rootMargin: PRELOAD_MARGIN },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [shown, total])

  return { shownRows: shown, sentinelRef }
}

export function truncationNotice(sheet: Pick<SheetModel, 'rowsTruncated' | 'colsTruncated'>): string | null {
  const rows = `ilk ${MAX_ROWS.toLocaleString('tr-TR')} satır`
  const cols = `ilk ${MAX_COLS} sütun`
  if (sheet.rowsTruncated && sheet.colsTruncated) return `Büyük tablo: ${rows} ve ${cols} gösteriliyor.`
  if (sheet.rowsTruncated) return `Büyük tablo: ${rows} gösteriliyor.`
  if (sheet.colsTruncated) return `Geniş tablo: ${cols} gösteriliyor.`
  return null
}

/** The row below [row] that isn't hidden, or [row] itself at the end of the sheet. */
export function nextVisibleRow(sheet: Pick<SheetModel, 'rows' | 'hiddenRows'>, row: number): number {
  for (let r = row + 1; r < sheet.rows.length; r++) if (!sheet.hiddenRows?.has(r)) return r
  return row
}

interface RowProps {
  row: SheetCell[]
  index: number
  height: number | undefined
  collapsed: boolean
  edited: ReadonlyMap<number, SheetCell> | undefined
  selectedCol: number | undefined
}

/** Memoized so an edit or selection change re-renders one row, not the whole sheet. */
const SheetRow = memo(function SheetRow({ row, index, height, collapsed, edited, selectedCol }: RowProps) {
  return (
    <tr data-row={index} className={collapsed ? 'is-collapsed' : undefined} style={height ? { height } : undefined}>
      <th scope="row">{index + 1}</th>
      {row.map((original, c) => {
        if (original.hidden) return null
        const cell = edited?.get(c) ?? original
        return (
          <td
            key={c}
            data-col={c}
            colSpan={cell.colSpan}
            rowSpan={cell.rowSpan}
            style={cellStyle(cell)}
            className={c === selectedCol ? 'is-selected' : undefined}
          >
            {cell.text}
          </td>
        )
      })}
    </tr>
  )
})

interface TableProps {
  sheet: SheetModel
  edited: ReadonlyMap<number, ReadonlyMap<number, SheetCell>> | undefined
  selected: CellPosition | null
  onCellTap?: (pos: CellPosition) => void
}

function positionOf(event: MouseEvent): CellPosition | null {
  const td = (event.target as Element).closest('td[data-col]')
  const tr = td?.closest('tr[data-row]')
  if (!td || !tr) return null
  return { row: Number(tr.getAttribute('data-row')), col: Number(td.getAttribute('data-col')) }
}

function SheetTable({ sheet, edited, selected, onCellTap }: TableProps) {
  const { shownRows, sentinelRef } = useProgressiveRows(sheet.rows.length)
  if (sheet.rows.length === 0) {
    return <p className="sheet__empty">Bu sayfa boş.</p>
  }
  return (
    <table
      className={`sheet__table${onCellTap ? ' is-editing' : ''}`}
      onClick={onCellTap && ((e) => positionOf(e) && onCellTap(positionOf(e)!))}
    >
      <colgroup>
        <col className="sheet__index-col" />
        {sheet.colWidths.map((width, i) => (
          <col key={i} style={{ width }} className={sheet.hiddenCols?.has(i) ? 'is-collapsed' : undefined} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th className="sheet__corner" aria-hidden="true" />
          {sheet.colWidths.map((_, i) => (
            <th key={i} scope="col">
              {columnLabel(i)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sheet.rows.slice(0, shownRows).map((row, r) => (
          <SheetRow
            key={r}
            row={row}
            index={r}
            height={sheet.rowHeights?.[r]}
            collapsed={sheet.hiddenRows?.has(r) ?? false}
            edited={edited?.get(r)}
            selectedCol={selected?.row === r ? selected.col : undefined}
          />
        ))}
        {shownRows < sheet.rows.length && (
          <tr ref={sentinelRef} aria-hidden="true">
            <td colSpan={sheet.colWidths.length + 1} className="sheet__more" />
          </tr>
        )}
      </tbody>
    </table>
  )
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

function SheetView({ bytes, parsed }: { bytes: Uint8Array; parsed: ParsedWorkbook }) {
  const [active, setActive] = useState(0)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<HTMLDivElement>(null)
  const sheet = parsed.sheets[Math.min(active, parsed.sheets.length - 1)]
  // Starts at 100%; pinch or − zooms out until the whole table width is visible.
  usePinchZoom({ scrollerRef, stageRef, contentRef: zoomRef, layout: 'natural', layoutKey: active })
  const { editing, overrides, selected, select, commit, flushRef, setDraftChanged } = useSheetEditing({
    bytes,
    excel: parsed.excel,
    sheet,
  })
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
      <div className="sheet__scroller" ref={scrollerRef}>
        <div className="sheet__stage" ref={stageRef}>
          <div className="sheet__zoom" ref={zoomRef}>
            <SheetTable
              key={active}
              sheet={sheet}
              edited={edited}
              selected={editing ? selected : null}
              onCellTap={editing ? handleCellTap : undefined}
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
