import { CELL_END, ROW_END, ROW_START, type RtfRow } from './markTables'

const TWIPS_PER_PX = 15
/** Word lets neighbouring rows differ by a hair; those edges are one column edge. */
const SAME_EDGE_TWIPS = 40
const MARKERS = new RegExp(`[${ROW_START}${CELL_END}${ROW_END}]\\??`, 'g')

interface BodyRow {
  definition: RtfRow
  cells: Element[][]
}

/** Column edges of a table: every cell edge of every row, nearly equal ones joined. */
export function columnEdges(rows: readonly RtfRow[]): number[] {
  const all = rows.flatMap((row) => [row.left, ...row.cells.map((cell) => cell.right)]).sort((a, b) => a - b)
  return all.reduce<number[]>((edges, x) => (edges.length && x - edges[edges.length - 1] < SAME_EDGE_TWIPS ? edges : [...edges, x]), [])
}

const nearest = (edges: readonly number[], x: number) =>
  edges.reduce((best, edge, i) => (Math.abs(edge - x) < Math.abs(edges[best] - x) ? i : best), 0)

function tableOf(rows: readonly BodyRow[], colors: readonly string[]): HTMLTableElement {
  const edges = columnEdges(rows.map((row) => row.definition))
  const table = document.createElement('table')
  table.className = 'rtf-table'
  table.style.width = `${(edges[edges.length - 1] - edges[0]) / TWIPS_PER_PX}px`
  const columns = table.appendChild(document.createElement('colgroup'))
  for (let i = 1; i < edges.length; i++) {
    columns.appendChild(document.createElement('col')).style.width = `${(edges[i] - edges[i - 1]) / TWIPS_PER_PX}px`
  }
  const body = table.appendChild(document.createElement('tbody'))
  // The cell each column currently belongs to, for cells that continue downwards.
  const above: (HTMLTableCellElement | undefined)[] = []

  for (const { definition, cells } of rows) {
    const tr = body.appendChild(document.createElement('tr'))
    if (definition.height) tr.style.height = `${definition.height / TWIPS_PER_PX}px`
    const indent = nearest(edges, definition.left)
    if (indent > 0) tr.appendChild(document.createElement('td')).colSpan = indent
    let column = indent
    let previous: HTMLTableCellElement | undefined
    definition.cells.forEach((cell, i) => {
      const end = Math.max(column + 1, nearest(edges, cell.right))
      const content = cells[i] ?? []
      const span = end - column
      if (cell.mergedLeft && previous) {
        previous.colSpan += span
        previous.append(...content.filter((block) => block.textContent?.trim()))
      } else if (cell.mergedUp && above[column]) {
        above[column]!.rowSpan++
        previous = undefined
      } else {
        const td = tr.appendChild(document.createElement('td'))
        td.colSpan = span
        for (const [name, shown] of Object.entries(cell.borders)) {
          if (shown) td.style.setProperty(`border-${name}`, '1px solid currentColor')
        }
        if (colors[cell.shade]) td.style.background = colors[cell.shade]
        td.append(...content)
        above.fill(undefined, column, end)
        above[column] = td
        previous = td
      }
      column = end
    })
  }
  return table
}

function stripMarkers(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    if (MARKERS.test(text.data)) text.data = text.data.replace(MARKERS, '')
    MARKERS.lastIndex = 0
  }
}

/** Turns the paragraphs marked by markTables into tables. [root] holds one element per paragraph. */
export function buildTables(root: ParentNode & Node, rows: readonly RtfRow[], colors: readonly string[]): void {
  const output: Node[] = []
  let table: BodyRow[] = []
  let cells: Element[][] = []
  // Paragraphs since the last cell or row; only what follows tells whether they are in the table.
  let open: Element[] = []
  let nextRow = 0

  const closeTable = () => {
    if (table.length) output.push(tableOf(table, colors))
    table = []
  }
  const flushOpen = () => {
    if (!open.length) return
    closeTable()
    output.push(...open)
    open = []
  }

  for (const paragraph of [...root.children]) {
    const text = paragraph.textContent ?? ''
    if (text.includes(ROW_START)) flushOpen()
    if (text.includes(CELL_END)) {
      cells.push([...open, paragraph])
      open = []
    } else if (text.includes(ROW_END)) {
      const definition = rows[nextRow++]
      if (definition?.cells.length) table.push({ definition, cells })
      else output.push(...cells.flat())
      cells = []
      open = []
    } else {
      open.push(paragraph)
    }
  }
  output.push(...cells.flat())
  flushOpen()
  closeTable()
  root.replaceChildren(...output)
  stripMarkers(root)
}
