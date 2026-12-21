/**
 * Links between table positions in the document and their elements on the
 * page, used to place the table handles and bars.
 */
import { getOverflowAncestors } from "@floating-ui/dom"
import type { ResolvedPos } from "@tiptap/pm/model"
import type { EditorState } from "@tiptap/pm/state"
import { CellSelection, TableMap, cellAround } from "@tiptap/pm/tables"
import type { EditorView } from "@tiptap/pm/view"
import { tableAt } from "./table-ops"

/** A cell of a table: rows and columns are table map indexes, end exclusive. */
export interface TableTarget {
  tablePos: number
  row: number
  col: number
  rowEnd: number
  colEnd: number
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export const sameTarget = (a: TableTarget | null, b: TableTarget | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.tablePos === b.tablePos &&
    a.row === b.row &&
    a.col === b.col &&
    a.rowEnd === b.rowEnd &&
    a.colEnd === b.colEnd)

/** The target for a position pointing right before a cell. */
function targetFromCell($cell: ResolvedPos): TableTarget | null {
  const table = $cell.node(-1)
  if (table?.type.spec.tableRole !== "table") return null
  const tableStart = $cell.start(-1)
  const rect = TableMap.get(table).findCell($cell.pos - tableStart)
  return {
    tablePos: tableStart - 1,
    row: rect.top,
    col: rect.left,
    rowEnd: rect.bottom,
    colEnd: rect.right,
  }
}

/** The cell holding the selection head; for a cell selection its head cell. */
export function selectionTarget(state: EditorState): TableTarget | null {
  const { selection } = state
  const $cell =
    selection instanceof CellSelection ? selection.$headCell : cellAround(selection.$head)
  return $cell ? targetFromCell($cell) : null
}

/** The target for a table cell element of the editor. */
export function targetFromElement(view: EditorView, cell: Element): TableTarget | null {
  try {
    const $pos = view.state.doc.resolve(view.posAtDOM(cell, 0))
    const $cell = cellAround($pos)
    return $cell ? targetFromCell($cell) : null
  } catch {
    // The element is not (or no longer) part of the document.
    return null
  }
}

export interface TableElements {
  wrapper: HTMLElement
  table: HTMLTableElement
  body: HTMLTableSectionElement
}

export function tableElements(view: EditorView, tablePos: number): TableElements | null {
  if (!tableAt(view.state.doc, tablePos)) return null
  const wrapper = view.nodeDOM(tablePos)
  if (!(wrapper instanceof HTMLElement)) return null
  const table = wrapper.querySelector(":scope > table")
  if (!(table instanceof HTMLTableElement)) return null
  const body = table.tBodies[0]
  if (!body) return null
  return { wrapper, table, body }
}

/** The row elements of a table, in document order. */
export function rowElements(elements: TableElements): HTMLTableRowElement[] {
  return Array.from(elements.body.children).filter(
    (el): el is HTMLTableRowElement => el.tagName === "TR"
  )
}

/**
 * Horizontal extent of every column. A column is measured on a cell that
 * covers only that column; when every cell of it is merged, the merged cell
 * is split evenly.
 */
export function columnRanges(view: EditorView, tablePos: number): { left: number; right: number }[] {
  const table = tableAt(view.state.doc, tablePos)
  if (!table) return []
  const map = TableMap.get(table)
  const ranges: { left: number; right: number }[] = []
  for (let col = 0; col < map.width; col++) {
    let range: { left: number; right: number } | null = null
    for (let row = 0; row < map.height && !range; row++) {
      const pos = map.map[row * map.width + col]
      if (table.nodeAt(pos)?.attrs.colspan !== 1) continue
      const el = view.nodeDOM(tablePos + 1 + pos)
      if (el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect()
        range = { left: rect.left, right: rect.right }
      }
    }
    if (!range) {
      const pos = map.map[col]
      const cellRect = map.findCell(pos)
      const el = view.nodeDOM(tablePos + 1 + pos)
      if (el instanceof HTMLElement) {
        const rect = el.getBoundingClientRect()
        const unit = rect.width / (cellRect.right - cellRect.left)
        const left = rect.left + (col - cellRect.left) * unit
        range = { left, right: left + unit }
      }
    }
    ranges.push(range ?? { left: 0, right: 0 })
  }
  return ranges
}

/** The scrolling parents of `el`, nearest first. */
export function scrollParents(el: Element): Element[] {
  return getOverflowAncestors(el).filter((a): a is Element => a instanceof Element)
}

/** The part of the viewport that the given scrolling parents do not clip. */
export function visibleArea(parents: Element[]): Box {
  const area: Box = {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  }
  for (const parent of parents) {
    const rect = parent.getBoundingClientRect()
    area.left = Math.max(area.left, rect.left)
    area.top = Math.max(area.top, rect.top)
    area.right = Math.min(area.right, rect.right)
    area.bottom = Math.min(area.bottom, rect.bottom)
  }
  return area
}

/** Bounding box of the selected cells, or of the merged cell holding the cursor. */
export function selectedCellsBox(view: EditorView): Box | null {
  const { selection } = view.state
  const boxes: DOMRect[] = []
  const add = (pos: number) => {
    const el = view.nodeDOM(pos)
    if (el instanceof HTMLElement) boxes.push(el.getBoundingClientRect())
  }
  if (selection instanceof CellSelection) {
    selection.forEachCell((_node, pos) => add(pos))
  } else {
    const $cell = cellAround(selection.$head)
    if ($cell) add($cell.pos)
  }
  if (boxes.length === 0) return null
  return {
    left: Math.min(...boxes.map((b) => b.left)),
    top: Math.min(...boxes.map((b) => b.top)),
    right: Math.max(...boxes.map((b) => b.right)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  }
}
