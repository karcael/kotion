/**
 * Where the table handles, add bars and cell toolbar go on the screen. All
 * values are viewport pixels for `position: fixed` elements.
 */
import { computePosition, flip, offset, shift } from "@floating-ui/dom"
import type { EditorView } from "@tiptap/pm/view"
import {
  columnRanges,
  rowElements,
  tableElements,
  visibleArea,
  type Box,
  type TableTarget,
} from "./table-dom"

/** Handles are 24 by 16 pixels; the long side runs along the row or column. */
export const HANDLE_LONG = 24
export const HANDLE_SHORT = 16
/** Thickness of the add bars and their distance from the table. */
export const BAR = 20
export const GAP = 4
/**
 * How far the row handle reaches out of the table's left edge. The block
 * drag handle ends 4 pixels left of the text column, which is where the
 * table starts, so the row handle stays clear of it.
 */
const ROW_HANDLE_OUTSET = 3

export interface ControlsLayout {
  rowHandle: Box | null
  colHandle: Box | null
  addRow: Box | null
  addColumn: Box | null
  /** The part of the viewport the page shows; controls stay inside it. */
  area: Box
  table: HTMLTableElement
}

/**
 * Places the controls of the target's table. A control that would fall
 * outside the visible page, or beside a part of the table scrolled out of
 * its wrapper, gets null.
 *
 * `parents` are the scrolling parents of the table wrapper (see
 * `scrollParents`), passed in so they are looked up once per table.
 */
export function layoutControls(
  view: EditorView,
  target: TableTarget,
  parents: Element[]
): ControlsLayout | null {
  const els = tableElements(view, target.tablePos)
  if (!els) return null

  const area = visibleArea(parents)
  const tableBox = els.table.getBoundingClientRect()
  const wrapperBox = els.wrapper.getBoundingClientRect()
  // The wrapper's scrollport: the table is cut off outside it.
  const portLeft = wrapperBox.left + els.wrapper.clientLeft
  const portRight = portLeft + els.wrapper.clientWidth
  const visLeft = Math.max(tableBox.left, portLeft, area.left)
  const visRight = Math.min(tableBox.right, portRight, area.right)
  const inArea = (top: number, bottom: number) => top >= area.top && bottom <= area.bottom

  // Row handle: across the left border of the row.
  let rowHandle: Box | null = null
  const rowEl = rowElements(els)[target.row]
  if (rowEl) {
    const rowBox = rowEl.getBoundingClientRect()
    const left = Math.max(tableBox.left, portLeft) - ROW_HANDLE_OUTSET
    const top = (rowBox.top + rowBox.bottom) / 2 - HANDLE_LONG / 2
    if (inArea(top, top + HANDLE_LONG)) {
      rowHandle = { left, top, right: left + HANDLE_SHORT, bottom: top + HANDLE_LONG }
    }
  }

  // Column handle: above the visible part of the column.
  let colHandle: Box | null = null
  const column = columnRanges(view, target.tablePos)[target.col]
  if (column) {
    const left = Math.max(column.left, portLeft)
    const right = Math.min(column.right, portRight)
    const top = tableBox.top - GAP - HANDLE_SHORT
    if (right - left >= HANDLE_LONG && inArea(top, top + HANDLE_SHORT)) {
      const x = (left + right) / 2 - HANDLE_LONG / 2
      colHandle = { left: x, top, right: x + HANDLE_LONG, bottom: top + HANDLE_SHORT }
    }
  }

  // Add-row bar: under the visible part of the table.
  const rowBarTop = tableBox.bottom + GAP
  const addRow =
    visRight - visLeft >= BAR && inArea(rowBarTop, rowBarTop + BAR)
      ? { left: visLeft, top: rowBarTop, right: visRight, bottom: rowBarTop + BAR }
      : null

  // Add-column bar: right of the table, only while that edge is in view. It
  // sits in the room the wrapper keeps on its right (see table.css).
  const colBarLeft = tableBox.right + GAP
  const colBarTop = Math.max(tableBox.top, area.top)
  const colBarBottom = Math.min(tableBox.bottom, area.bottom)
  const addColumn =
    colBarLeft + BAR <= portRight + 0.5 && colBarBottom - colBarTop >= BAR
      ? { left: colBarLeft, top: colBarTop, right: colBarLeft + BAR, bottom: colBarBottom }
      : null

  return { rowHandle, colHandle, addRow, addColumn, area, table: els.table }
}

/** Moves a fixed element onto a box, or hides it for null. */
export function placeBox(el: HTMLElement | null, box: Box | null) {
  if (!el) return
  if (!box) {
    el.style.visibility = "hidden"
    return
  }
  el.style.visibility = "visible"
  el.style.left = `${box.left}px`
  el.style.top = `${box.top}px`
  el.style.width = `${box.right - box.left}px`
  el.style.height = `${box.bottom - box.top}px`
}

// Positioning is asynchronous; only the latest request for an element counts.
const placeRequests = new WeakMap<HTMLElement, number>()

/** Hides an element positioned with `placeAbove` and drops its pending placement. */
export function hidePlaced(el: HTMLElement) {
  placeRequests.set(el, (placeRequests.get(el) ?? 0) + 1)
  el.style.visibility = "hidden"
}

/**
 * Places a toolbar over a box, or under it when there is no room above, so
 * it never covers the box. Hidden when the box is out of the visible area.
 */
export function placeAbove(el: HTMLElement, box: Box | null, area: Box, context: Element) {
  if (!box || box.bottom <= area.top || box.top >= area.bottom) {
    hidePlaced(el)
    return
  }
  const request = (placeRequests.get(el) ?? 0) + 1
  placeRequests.set(el, request)
  const reference = {
    getBoundingClientRect: () =>
      DOMRect.fromRect({
        x: box.left,
        y: box.top,
        width: box.right - box.left,
        height: box.bottom - box.top,
      }),
    contextElement: context,
  }
  computePosition(reference, el, {
    strategy: "fixed",
    placement: "top-start",
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  })
    .then(({ x, y }) => {
      if (placeRequests.get(el) !== request) return
      el.style.left = `${x}px`
      el.style.top = `${y}px`
      el.style.visibility = "visible"
    })
    .catch(() => {
      if (placeRequests.get(el) === request) el.style.visibility = "hidden"
    })
}
