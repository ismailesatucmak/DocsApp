import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type ExcelJS from 'exceljs'
import { postDocument, postEvent, registerViewerApi } from '../editing/bridge'
import { mark } from '../timing'
import { editableText, parseCellInput, type CellInput } from './editing'
import { formatValue, plainValue, type SheetCell, type SheetModel } from './sheetModel'
import { inspectWorkbook, patchWorkbook, type SheetInfo, type WorkbookEdits } from './xlsxPatch'

/** 0-based row/column inside a sheet, matching SheetModel.rows. */
export interface CellPosition {
  row: number
  col: number
}

/** Display replacements for edited cells: sheet name → row → column → cell. */
export type CellOverrides = ReadonlyMap<string, ReadonlyMap<number, ReadonlyMap<number, SheetCell>>>

export interface SelectedCell extends CellPosition {
  ref: string
  /** Text the edit box starts with. */
  initial: string
  /** Why the cell can't be edited, or null when it can. */
  lockedReason: string | null
}

const columnLetters = (index: number) => {
  let label = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + ((n - 1) % 26)) + label
  return label
}
export const cellRef = ({ row, col }: CellPosition) => `${columnLetters(col)}${row + 1}`

function displayCell(base: SheetCell, input: CellInput, numFmt: string | undefined): SheetCell {
  const { formula: _formula, ...rest } = base
  if (input.kind === 'empty') return { ...rest, text: '', numeric: false }
  if (input.kind === 'text') return { ...rest, text: input.value, numeric: false }
  return { ...rest, ...formatValue(input.value, numFmt) }
}

function inputValue(input: CellInput): unknown {
  return input.kind === 'empty' ? null : input.value
}

function withOverride(all: CellOverrides, sheet: string, { row, col }: CellPosition, cell: SheetCell): CellOverrides {
  const rows = new Map(all.get(sheet) ?? [])
  rows.set(row, new Map(rows.get(row) ?? []).set(col, cell))
  return new Map(all).set(sheet, rows)
}

/** Edits minus those that were written; an entry replaced after the save started is kept. */
function withoutSaved(edits: WorkbookEdits, saved: WorkbookEdits): WorkbookEdits {
  const result: WorkbookEdits = new Map()
  for (const [sheet, cells] of edits) {
    const savedCells = saved.get(sheet)
    const remaining = new Map([...cells].filter(([ref, input]) => savedCells?.get(ref) !== input))
    if (remaining.size) result.set(sheet, remaining)
  }
  return result
}

const withEdit = (edits: WorkbookEdits, sheet: string, ref: string, input: CellInput): WorkbookEdits =>
  new Map(edits).set(sheet, new Map(edits.get(sheet) ?? []).set(ref, input))

const fractionOfDay = (value: unknown): number => {
  const serial = value instanceof Date ? (value.getTime() - EXCEL_EPOCH_MS) / MS_PER_DAY : value
  return typeof serial === 'number' ? serial - Math.floor(serial) : 0
}

const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)
const MS_PER_DAY = 86_400_000

interface Options {
  bytes: Uint8Array
  excel: ExcelJS.Workbook | undefined
  sheet: SheetModel | undefined
}

/**
 * Cell editing for .xlsx: keeps the edits, shows them in place, and answers the host's save requests by
 * patching the original package (see xlsxPatch).
 */
export function useSheetEditing({ bytes, excel, sheet }: Options) {
  const [editing, setEditing] = useState(false)
  const [position, setPosition] = useState<CellPosition | null>(null)
  const [overrides, setOverrides] = useState<CellOverrides>(new Map())
  // Edits not yet in the file vs. every value typed this session (the edit box starts from the latter).
  const editsRef = useRef<WorkbookEdits>(new Map())
  const committedRef = useRef<WorkbookEdits>(new Map())
  const baseRef = useRef(bytes)
  const producedRef = useRef<{ bytes: Uint8Array; edits: WorkbookEdits } | null>(null)
  // Commits text still in the edit box; the view registers it so a save never misses a typed value.
  const flushRef = useRef<() => void>(() => {})
  const dirtyRef = useRef(false)
  const editable = excel !== undefined

  // Parsing the package is only needed once the user starts editing.
  const [info, setInfo] = useState<Map<string, SheetInfo> | null>(null)
  useEffect(() => {
    if (!editing || info || !editable) return
    try {
      setInfo(inspectWorkbook(baseRef.current))
    } catch (error) {
      console.error('inspectWorkbook failed', error)
      setInfo(new Map())
    }
  }, [editing, info, editable])

  const setDirty = useCallback((dirty: boolean) => {
    if (dirtyRef.current === dirty) return
    dirtyRef.current = dirty
    postEvent({ type: 'dirty', dirty })
  }, [])

  useEffect(() => {
    if (!editable) return postEvent({ type: 'viewOnly' })
    return registerViewerApi({
      setEditing: (on) => {
        if (!on) flushRef.current()
        setEditing(on)
        if (!on) setPosition(null)
        postEvent({ type: 'editing', editing: on })
      },
      requestSave: () => {
        try {
          const started = performance.now()
          flushRef.current()
          const edits = editsRef.current
          const output = patchWorkbook(baseRef.current, edits)
          mark(`xlsx patched ${output.byteLength}B in ${Math.round(performance.now() - started)}ms`)
          producedRef.current = { bytes: output, edits }
          postDocument(output)
        } catch (error) {
          console.error('xlsx save failed', error)
          postEvent({ type: 'saveFailed', reason: 'invalid-output' })
        }
      },
      markSaved: () => {
        const produced = producedRef.current
        if (!produced) return
        // The file now holds the patched bytes: later saves patch on top of them. Cells changed while the
        // save was in flight are not in those bytes and stay pending.
        baseRef.current = produced.bytes
        producedRef.current = null
        editsRef.current = withoutSaved(editsRef.current, produced.edits)
        setDirty(editsRef.current.size > 0)
      },
    })
  }, [editable, setDirty])

  // The tab switched: drop a selection that belongs to another sheet.
  const sheetName = sheet?.name
  useEffect(() => setPosition(null), [sheetName])

  const cellAt = useCallback(
    (pos: CellPosition): SheetCell | undefined =>
      (sheetName && overrides.get(sheetName)?.get(pos.row)?.get(pos.col)) || sheet?.rows.at(pos.row)?.[pos.col],
    [overrides, sheet, sheetName],
  )

  /** The cell's current value (typed this session, else from the file) and its number format. */
  const valueAt = useCallback(
    (pos: CellPosition, ref: string) => {
      const excelCell = sheetName ? excel?.getWorksheet(sheetName)?.getCell(pos.row + 1, pos.col + 1) : undefined
      const committed = sheetName ? committedRef.current.get(sheetName)?.get(ref) : undefined
      return { raw: committed ? inputValue(committed) : plainValue(excelCell?.value ?? null), numFmt: excelCell?.numFmt }
    },
    [excel, sheetName],
  )

  const selected = useMemo<SelectedCell | null>(() => {
    if (!position || !sheetName || !excel) return null
    const ref = cellRef(position)
    const cell = cellAt(position)
    const sheetInfo = info?.get(sheetName)
    const { raw, numFmt } = valueAt(position, ref)
    const lockedReason = !info
      ? 'Hazırlanıyor…'
      : !sheetInfo?.editable
        ? 'Bu sayfa düzenlenemiyor.'
        : cell?.formula
          ? 'Formül hücresi: değerini Excel hesaplar.'
          : sheetInfo.locked.has(ref)
            ? 'Bu hücre düzenlenemez (tablo başlığı ya da dizi formülü).'
            : raw instanceof Date && !cell?.date
              ? 'Saat hücreleri düzenlenemez.'
              : cell?.date && excel.properties.date1904
                ? 'Bu kitapta tarih hücreleri düzenlenemez (1904 tarih sistemi).'
                : null
    return { ...position, ref, initial: editableText(raw, numFmt), lockedReason }
    // cellAt changes with every commit, which keeps `initial` current.
  }, [position, sheetName, excel, info, cellAt, valueAt])

  const commit = useCallback(
    (text: string) => {
      if (!selected || selected.lockedReason || !sheetName) return
      const base = cellAt(selected)
      const { raw, numFmt } = valueAt(selected, selected.ref)
      const parsed = parseCellInput(text, { dateCell: base?.date })
      // Editing the date of a date-time cell keeps its time.
      const input: CellInput =
        base?.date && parsed.kind === 'number' && Number.isInteger(parsed.value)
          ? { kind: 'number', value: parsed.value + fractionOfDay(raw) }
          : parsed
      editsRef.current = withEdit(editsRef.current, sheetName, selected.ref, input)
      committedRef.current = withEdit(committedRef.current, sheetName, selected.ref, input)
      setOverrides((all) => withOverride(all, sheetName, selected, displayCell(base ?? { text: '' }, input, numFmt)))
      setDirty(true)
    },
    [selected, sheetName, cellAt, valueAt, setDirty],
  )

  /** A typed but uncommitted value counts as an unsaved change (save button, leave dialog). */
  const setDraftChanged = useCallback(
    (changed: boolean) => setDirty(changed || editsRef.current.size > 0),
    [setDirty],
  )

  return { editable, editing, overrides, selected, select: setPosition, commit, flushRef, setDraftChanged }
}
