import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { StatusView } from '../components/StatusView'
import { MAX_COLS, MAX_ROWS, type SheetCell, type SheetModel } from '../sheet/sheetModel'
import { parseWorkbook } from '../sheet/parseWorkbook'
import { mark } from '../timing'
import type { RendererProps } from './types'
import './sheet.css'

const INITIAL_ROWS = 200
const ROW_BATCH = 300
const PRELOAD_MARGIN = '0px 0px 800px 0px'

type ParseState ={ status: 'parsing' } | { status: 'ready'; sheets: SheetModel[] } | { status: 'error' }

function columnLabel(index: number): string {
  let label = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label
  }
  return label
}

function cellStyle(cell: SheetCell): CSSProperties | undefined {
  const s = cell.style
  if (!s && !cell.numeric) return undefined
  const decoration = [s?.underline && 'underline', s?.strike && 'line-through'].filter(Boolean).join(' ')
  return {
    fontWeight: s?.bold ? 700 : undefined,
    fontStyle: s?.italic ? 'italic' : undefined,
    textDecoration: decoration || undefined,
    color: s?.color ?? (s?.background ? '#1c1b19' : undefined),
    background: s?.background,
    textAlign: s?.align ?? (cell.numeric ? 'right' : undefined),
    whiteSpace: s?.wrap ? 'pre-wrap' : undefined,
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
      { rootMargin: PRELOAD_MARGIN },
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

function SheetTable({ sheet }: { sheet: SheetModel }) {
  const { shownRows, sentinelRef } = useProgressiveRows(sheet.rows.length)
  if (sheet.rows.length === 0) {
    return <p className="sheet__empty">Bu sayfa boş.</p>
  }
  return (
    <table className="sheet__table">
      <colgroup>
        <col className="sheet__index-col" />
        {sheet.colWidths.map((width, i) => (
          <col key={i} style={{ width }} />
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
          <tr key={r}>
            <th scope="row">{r + 1}</th>
            {row.map((cell, c) =>
              cell.hidden ? null : (
                <td key={c} colSpan={cell.colSpan} rowSpan={cell.rowSpan} style={cellStyle(cell)}>
                  {cell.text}
                </td>
              ),
            )}
          </tr>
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

export default function SheetRenderer({ bytes, ext, onReady }: RendererProps) {
  const [state, setState] = useState<ParseState>({ status: 'parsing' })
  const [active, setActive] = useState(0)

  useEffect(() => {
    let cancelled = false
    mark('sheet parse start')
    parseWorkbook(bytes, ext)
      .then((sheets) => {
        mark(`sheet parsed (${sheets.length} sheets)`)
        if (!cancelled) setState({ status: 'ready', sheets })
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

  const sheet = state.sheets[Math.min(active, state.sheets.length - 1)]
  const notice = truncationNotice(sheet)
  return (
    <div className="renderer sheet">
      {notice && (
        <p className="sheet__notice" role="note">
          {notice}
        </p>
      )}
      <div className="sheet__scroller">
        <SheetTable key={active} sheet={sheet} />
      </div>
      {state.sheets.length > 1 && (
        <nav className="sheet__tabs" aria-label="Sayfalar">
          {state.sheets.map((s, i) => (
            <button
              key={s.name + i}
              type="button"
              className="sheet__tab"
              aria-current={i === active ? 'page' : undefined}
              onClick={() => setActive(i)}
            >
              {s.name}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
