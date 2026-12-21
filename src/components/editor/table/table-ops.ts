/**
 * Table operations aimed at one table, row or column by position.
 *
 * The handles and menus act on the row or column under the pointer, which is
 * not necessarily where the cursor is, so these commands take the table's
 * position (the position right before the table node) and indexes instead of
 * reading the selection like the stock prosemirror-tables commands do. Each
 * one is a plain ProseMirror command: called without `dispatch` it only
 * reports whether it can run.
 */
import { Fragment, type Node as PMNode } from "@tiptap/pm/model"
import {
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state"
import {
  TableMap,
  addColumn,
  addRow,
  removeColumn,
  removeRow,
  tableNodeTypes,
  type TableRect,
} from "@tiptap/pm/tables"
import { isCellAlign, type CellAlign } from "./cell-align"
import { toTableLayout, type TableLayout } from "@/lib/table-width"

/** Largest table the size picker offers. */
const MAX_TABLE_SIZE = 20

export function clampTableSize(rows: number, cols: number) {
  const clamp = (n: number) =>
    Number.isFinite(n) ? Math.min(MAX_TABLE_SIZE, Math.max(1, Math.floor(n))) : 1
  return { rows: clamp(rows), cols: clamp(cols) }
}

/** The table node starting at `pos`, or null when something else is there. */
export function tableAt(doc: PMNode, pos: number): PMNode | null {
  if (!Number.isInteger(pos) || pos < 0 || pos >= doc.content.size) return null
  const node = doc.nodeAt(pos)
  return node?.type.spec.tableRole === "table" ? node : null
}

interface TableContext {
  state: EditorState
  table: PMNode
  map: TableMap
  tablePos: number
  tableStart: number
  rect: TableRect
}

/**
 * Wraps a builder into a command. The builder returns the transaction to
 * dispatch, or null when the operation does not apply.
 */
function tableCommand(
  tablePos: number,
  build: (ctx: TableContext) => Transaction | null
): Command {
  return (state, dispatch) => {
    const table = tableAt(state.doc, tablePos)
    if (!table) return false
    const map = TableMap.get(table)
    const tableStart = tablePos + 1
    const rect: TableRect = {
      left: 0,
      top: 0,
      right: map.width,
      bottom: map.height,
      map,
      table,
      tableStart,
    }
    const tr = build({ state, table, map, tablePos, tableStart, rect })
    if (!tr) return false
    dispatch?.(tr)
    return true
  }
}

const isHeaderCell = (node: PMNode | null | undefined) =>
  node?.type.spec.tableRole === "header_cell"

/** Positions (relative to the table start) of the cells covering a rect. */
function cellsIn(map: TableMap, left: number, top: number, right: number, bottom: number) {
  return map.cellsInRect({ left, top, right, bottom })
}

export function hasHeaderRow(table: PMNode): boolean {
  const map = TableMap.get(table)
  return cellsIn(map, 0, 0, map.width, 1).every((pos) => isHeaderCell(table.nodeAt(pos)))
}

export function hasHeaderColumn(table: PMNode): boolean {
  const map = TableMap.get(table)
  return cellsIn(map, 0, 0, 1, map.height).every((pos) => isHeaderCell(table.nodeAt(pos)))
}

/** True when no cell of the row is merged with a cell of another row. */
function rowIsSimple(map: TableMap, row: number): boolean {
  const { width, height } = map
  for (let col = 0; col < width; col++) {
    const index = row * width + col
    const pos = map.map[index]
    if (row > 0 && map.map[index - width] === pos) return false
    if (row < height - 1 && map.map[index + width] === pos) return false
  }
  return true
}

/** True when no cell of the column is merged with a cell of another column. */
function columnIsSimple(map: TableMap, col: number): boolean {
  const { width, height } = map
  for (let row = 0; row < height; row++) {
    const index = row * width + col
    const pos = map.map[index]
    if (col > 0 && map.map[index - 1] === pos) return false
    if (col < width - 1 && map.map[index + 1] === pos) return false
  }
  return true
}

/** Puts the cursor at the start of the cell covering (row, col). */
function selectCell(tr: Transaction, tablePos: number, row: number, col: number) {
  const table = tableAt(tr.doc, tablePos)
  if (!table) return
  const map = TableMap.get(table)
  if (row >= map.height || col >= map.width) return
  const cellPos = tablePos + 1 + map.map[row * map.width + col]
  tr.setSelection(TextSelection.near(tr.doc.resolve(cellPos + 1)))
}

/** Puts the cursor in the cell covering (row, col) and scrolls it into view. */
export function selectCellAt(tablePos: number, row: number, col: number): Command {
  return tableCommand(tablePos, ({ state, map }) => {
    if (row < 0 || col < 0 || row >= map.height || col >= map.width) return null
    const tr = state.tr
    selectCell(tr, tablePos, row, col)
    return tr.scrollIntoView()
  })
}

export function insertRowAt(tablePos: number, index: number): Command {
  return tableCommand(tablePos, ({ state, table, map, tableStart, rect }) => {
    if (!Number.isInteger(index) || index < 0 || index > map.height) return null
    const headerRow = hasHeaderRow(table)
    const tr = addRow(state.tr, rect, index)

    // New cells take the alignment of their column, so a right-aligned number
    // column stays right-aligned. The header row is not a good reference when
    // a body row is available.
    const next = tableAt(tr.doc, tablePos)
    if (!next) return tr
    const nextMap = TableMap.get(next)
    const refRow =
      index > 0 && !(index - 1 === 0 && headerRow)
        ? index - 1
        : index + 1 < nextMap.height
          ? index + 1
          : index - 1
    if (refRow < 0) return tr
    for (let col = 0; col < nextMap.width; col++) {
      const pos = nextMap.map[index * nextMap.width + col]
      const rectOfCell = nextMap.findCell(pos)
      // Skip cells that only reach into the new row from above.
      if (rectOfCell.top !== index || rectOfCell.left !== col) continue
      const cell = next.nodeAt(pos)
      const ref = next.nodeAt(nextMap.map[refRow * nextMap.width + col])
      const align = ref?.attrs.textAlign
      if (cell && isCellAlign(align) && cell.attrs.textAlign !== align) {
        tr.setNodeMarkup(tableStart + pos, undefined, { ...cell.attrs, textAlign: align })
      }
    }
    return tr
  })
}

export function insertColumnAt(tablePos: number, index: number): Command {
  return tableCommand(tablePos, ({ state, map, rect }) => {
    if (!Number.isInteger(index) || index < 0 || index > map.width) return null
    return addColumn(state.tr, rect, index)
  })
}

/** Deletes a row. The last remaining row is refused: delete the table instead. */
export function deleteRowAt(tablePos: number, row: number): Command {
  return tableCommand(tablePos, ({ state, map, rect }) => {
    if (map.height <= 1 || !Number.isInteger(row) || row < 0 || row >= map.height) {
      return null
    }
    const tr = state.tr
    removeRow(tr, rect, row)
    return tr
  })
}

/** Deletes a column. The last remaining column is refused. */
export function deleteColumnAt(tablePos: number, col: number): Command {
  return tableCommand(tablePos, ({ state, map, rect }) => {
    if (map.width <= 1 || !Number.isInteger(col) || col < 0 || col >= map.width) {
      return null
    }
    const tr = state.tr
    removeColumn(tr, rect, col)
    return tr
  })
}

export function deleteTableAt(tablePos: number): Command {
  return tableCommand(tablePos, ({ state, table }) =>
    state.tr.delete(tablePos, tablePos + table.nodeSize)
  )
}

/**
 * Moves a row from one index to another. Rows joined by a merged cell are
 * refused, and so is the header row, which always stays on top.
 */
export function moveRow(tablePos: number, from: number, to: number): Command {
  return tableCommand(tablePos, ({ state, table, map }) => {
    const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < map.height
    if (!valid(from) || !valid(to) || from === to) return null
    if (hasHeaderRow(table) && (from === 0 || to === 0)) return null
    for (let row = Math.min(from, to); row <= Math.max(from, to); row++) {
      if (!rowIsSimple(map, row)) return null
    }

    const rows: PMNode[] = []
    table.forEach((row) => rows.push(row))
    const [moved] = rows.splice(from, 1)
    rows.splice(to, 0, moved)

    const tr = state.tr.replaceWith(
      tablePos,
      tablePos + table.nodeSize,
      table.type.create(table.attrs, rows, table.marks)
    )
    selectCell(tr, tablePos, to, 0)
    return tr
  })
}

/**
 * Moves a column from one index to another. Columns joined by a merged cell
 * are refused, and so is the header column, which always stays on the left.
 */
export function moveColumn(tablePos: number, from: number, to: number): Command {
  return tableCommand(tablePos, ({ state, table, map }) => {
    const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < map.width
    if (!valid(from) || !valid(to) || from === to) return null
    if (hasHeaderColumn(table) && (from === 0 || to === 0)) return null
    for (let col = Math.min(from, to); col <= Math.max(from, to); col++) {
      if (!columnIsSimple(map, col)) return null
    }

    const order = Array.from({ length: map.width }, (_, i) => i)
    order.splice(to, 0, ...order.splice(from, 1))
    const newIndex = (col: number) => order.indexOf(col)

    // Each row holds only the cells that start in it; sort them by the new
    // index of the column they start in. Cells outside the moved range keep
    // their order because the permutation leaves them in place.
    const rows: PMNode[] = []
    let offset = 0
    table.forEach((row) => {
      const cells: { node: PMNode; col: number }[] = []
      let cellOffset = offset + 1
      row.forEach((cell) => {
        cells.push({ node: cell, col: newIndex(map.findCell(cellOffset).left) })
        cellOffset += cell.nodeSize
      })
      cells.sort((a, b) => a.col - b.col)
      rows.push(row.copy(Fragment.from(cells.map((c) => c.node))))
      offset += row.nodeSize
    })

    const tr = state.tr.replaceWith(
      tablePos,
      tablePos + table.nodeSize,
      table.type.create(table.attrs, rows, table.marks)
    )
    selectCell(tr, tablePos, 0, to)
    return tr
  })
}

/**
 * Inserts a copy of a row right below it. A copy of the header row becomes a
 * body row; rows joined to another by a merged cell are refused.
 */
export function duplicateRow(tablePos: number, row: number): Command {
  return tableCommand(tablePos, ({ state, table, map, tableStart }) => {
    if (!Number.isInteger(row) || row < 0 || row >= map.height) return null
    if (!rowIsSimple(map, row)) return null

    const source = table.child(row)
    let cells = source.content
    if (row === 0 && hasHeaderRow(table)) {
      const types = tableNodeTypes(state.schema)
      const keepFirst = hasHeaderColumn(table)
      const converted: PMNode[] = []
      source.forEach((cell, _offset, index) => {
        const type = index === 0 && keepFirst ? cell.type : types.cell
        converted.push(type.create(cell.attrs, cell.content, cell.marks))
      })
      cells = Fragment.from(converted)
    }

    let insertAt = tableStart
    for (let i = 0; i <= row; i++) insertAt += table.child(i).nodeSize
    return state.tr.insert(insertAt, source.copy(cells))
  })
}

function toggleHeader(tablePos: number, axis: "row" | "column"): Command {
  return tableCommand(tablePos, ({ state, table, map, tableStart }) => {
    const types = tableNodeTypes(state.schema)
    const isOn = axis === "row" ? hasHeaderRow(table) : hasHeaderColumn(table)
    // Turning one header off keeps the shared corner cell when the other
    // header stays on.
    const otherOn = axis === "row" ? hasHeaderColumn(table) : hasHeaderRow(table)
    const target = isOn ? types.cell : types.header_cell
    const positions =
      axis === "row"
        ? cellsIn(map, 0, 0, map.width, 1)
        : cellsIn(map, 0, 0, 1, map.height)

    const tr = state.tr
    for (const pos of positions) {
      const cell = table.nodeAt(pos)
      if (!cell || cell.type === target) continue
      const rect = map.findCell(pos)
      const inCorner = rect.top === 0 && rect.left === 0
      if (isOn && otherOn && inCorner) continue
      tr.setNodeMarkup(tableStart + pos, target, cell.attrs, cell.marks)
    }
    return tr
  })
}

export const toggleHeaderRowAt = (tablePos: number) => toggleHeader(tablePos, "row")
export const toggleHeaderColumnAt = (tablePos: number) =>
  toggleHeader(tablePos, "column")

/** The alignment most cells of a column share; ties go to the topmost. */
export function columnAlign(table: PMNode, col: number): CellAlign {
  const map = TableMap.get(table)
  if (col < 0 || col >= map.width) return "left"
  const counts = new Map<CellAlign, number>()
  for (const pos of cellsIn(map, col, 0, col + 1, map.height)) {
    const value = table.nodeAt(pos)?.attrs.textAlign
    const align = isCellAlign(value) ? value : "left"
    counts.set(align, (counts.get(align) ?? 0) + 1)
  }
  let best: CellAlign = "left"
  let bestCount = 0
  for (const [align, count] of counts) {
    if (count > bestCount) {
      best = align
      bestCount = count
    }
  }
  return best
}

/** Aligns every cell of a column, the header cell included. */
export function setColumnAlign(tablePos: number, col: number, align: CellAlign): Command {
  return tableCommand(tablePos, ({ state, table, map, tableStart }) => {
    if (!Number.isInteger(col) || col < 0 || col >= map.width) return null
    const tr = state.tr
    for (const pos of cellsIn(map, col, 0, col + 1, map.height)) {
      const cell = table.nodeAt(pos)
      if (cell && cell.attrs.textAlign !== align) {
        tr.setNodeMarkup(tableStart + pos, undefined, { ...cell.attrs, textAlign: align })
      }
    }
    return tr
  })
}

/** Whether the table may leave the text column; see table/wide-tables.ts. */
export function tableLayout(table: PMNode): TableLayout {
  return toTableLayout(table.attrs.layout)
}

export function setTableLayout(tablePos: number, layout: TableLayout): Command {
  return (state, dispatch) => {
    const table = tableAt(state.doc, tablePos)
    if (!table || tableLayout(table) === layout) return false
    dispatch?.(state.tr.setNodeMarkup(tablePos, undefined, { ...table.attrs, layout }))
    return true
  }
}

export type TablePin = "pinRow" | "pinColumn"

/** Whether the first row or the first column stays in view while scrolling. */
export function isPinned(table: PMNode, pin: TablePin): boolean {
  return table.attrs[pin] === true
}

export function togglePin(tablePos: number, pin: TablePin): Command {
  return (state, dispatch) => {
    const table = tableAt(state.doc, tablePos)
    if (!table) return false
    dispatch?.(
      state.tr.setNodeMarkup(tablePos, undefined, { ...table.attrs, [pin]: !isPinned(table, pin) })
    )
    return true
  }
}

/**
 * Clears the stored column widths so the columns share the table width
 * equally again. Does nothing when no width is stored.
 */
export function equalizeColumns(tablePos: number): Command {
  return tableCommand(tablePos, ({ state, table, tableStart }) => {
    const tr = state.tr
    let changed = false
    table.descendants((node, pos) => {
      const role = node.type.spec.tableRole
      if (role !== "cell" && role !== "header_cell") return true
      if (node.attrs.colwidth) {
        tr.setNodeMarkup(tableStart + pos, undefined, { ...node.attrs, colwidth: null })
        changed = true
      }
      return false
    })
    return changed ? tr : null
  })
}
