import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties, type MouseEvent, type RefObject } from 'react'
import { type CellEdge, type SheetCell, type SheetModel } from '../../sheet/sheetModel'
import type { RowChunk } from '../../sheet/rowWindow'
import type { CellPosition } from '../../sheet/useSheetEditing'
import { useRowWindow, type RowLocator } from './useRowWindow'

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
  /** The rows of the shown part. */
  chunks: readonly RowChunk[]
  edited: ReadonlyMap<number, ReadonlyMap<number, SheetCell>> | undefined
  scrollerRef: RefObject<HTMLDivElement | null>
  selected: CellPosition | null
  onCellTap?: (pos: CellPosition) => void
  locatorRef?: RefObject<RowLocator | null>
  /** Draw this many rows from the top at once, for printing. */
  drawRows?: number
}

function positionOf(event: MouseEvent): CellPosition | null {
  const td = (event.target as Element).closest('td[data-col]')
  const tr = td?.closest('tr[data-row]')
  if (!td || !tr) return null
  return { row: Number(tr.getAttribute('data-row')), col: Number(td.getAttribute('data-col')) }
}

/** Holds the place of the rows that aren't drawn. */
function Spacer({ height, columns }: { height: number; columns: number }) {
  if (height <= 0) return null
  return (
    <tbody aria-hidden="true">
      <tr style={{ height }}>
        <td colSpan={columns} className="sheet__spacer" />
      </tr>
    </tbody>
  )
}

/**
 * Columns grow to fit their longest text, but only the drawn rows count. Remembering the widest size seen keeps
 * the columns from shrinking and jumping as rows come and go.
 */
function useStableColumns(tableRef: RefObject<HTMLTableElement | null>, widths: readonly number[]) {
  const seenRef = useRef(widths)
  useLayoutEffect(() => {
    const table = tableRef.current
    if (!table) return
    const headers = table.querySelectorAll<HTMLElement>('thead th[scope]')
    const next = seenRef.current.map((width, i) => Math.max(width, headers[i]?.offsetWidth ?? 0))
    if (next.every((width, i) => width === seenRef.current[i])) return
    seenRef.current = next
    table.querySelectorAll<HTMLElement>('col[data-col]').forEach((col, i) => (col.style.width = `${next[i]}px`))
  })
  return seenRef
}

export function SheetTable({ sheet, chunks, edited, scrollerRef, selected, onCellTap, locatorRef, drawRows }: TableProps) {
  const tableRef = useRef<HTMLTableElement>(null)
  const shown = useRowWindow(chunks, scrollerRef, tableRef, locatorRef)
  const firstRow = chunks[0]?.start ?? 0
  const lastDrawn = drawRows ? firstRow + drawRows : Infinity
  const { first, last, before, after } = drawRows
    ? { first: 0, last: chunks.filter((chunk) => chunk.start - firstRow < drawRows).length - 1, before: 0, after: 0 }
    : shown
  const widthsRef = useStableColumns(tableRef, sheet.colWidths)
  const columns = sheet.colWidths.length + 1
  const header = useMemo(
    () => (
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
    ),
    [sheet],
  )
  if (sheet.rows.length === 0) {
    return <p className="sheet__empty">Bu sayfa boş.</p>
  }
  return (
    <table
      ref={tableRef}
      className={`sheet__table${onCellTap ? ' is-editing' : ''}`}
      aria-rowcount={sheet.rows.length}
      onClick={onCellTap && ((e) => positionOf(e) && onCellTap(positionOf(e)!))}
    >
      <colgroup>
        <col className="sheet__index-col" />
        {sheet.colWidths.map((_, i) => (
          <col
            key={i}
            data-col={i}
            style={{ width: widthsRef.current[i] }}
            className={sheet.hiddenCols?.has(i) ? 'is-collapsed' : undefined}
          />
        ))}
      </colgroup>
      {header}
      <Spacer height={before} columns={columns} />
      {chunks.slice(first, last + 1).map((chunk, i) => (
        <tbody key={chunk.start} data-chunk={first + i}>
          {Array.from({ length: Math.min(chunk.end, lastDrawn) - chunk.start }, (_, k) => chunk.start + k).map((r) => (
            <SheetRow
              key={r}
              row={sheet.rows.at(r)!}
              index={r}
              height={sheet.rowHeights?.[r]}
              collapsed={sheet.hiddenRows?.has(r) ?? false}
              edited={edited?.get(r)}
              selectedCol={selected?.row === r ? selected.col : undefined}
            />
          ))}
        </tbody>
      ))}
      <Spacer height={after} columns={columns} />
    </table>
  )
}
