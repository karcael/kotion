import { Extension } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view"
import {
  naturalTableWidth,
  placeWideTable,
  toTableLayout,
  type CellWidths,
  type Span,
  type WidePlacement,
} from "@/lib/table-width"
import { scrollParents } from "./table-dom"

// Tables that need more room than the text column reach into the free space
// beside it. The placement is measured from the page (text column, usable
// area) and from the table's stored column widths, never from the table's own
// box, so applying it cannot change the next measurement. It is applied as a
// node decoration, which works with and without the table's node view
// (editable and read-only pages).

interface Placed extends WidePlacement {
  pos: number
}

interface WideState {
  placed: Placed[]
  /** Serialised `placed`, to tell a new measurement from the current one. */
  key: string
}

const wideTablesKey = new PluginKey<WideState>("wideTables")

/** Border of the table box and the room kept for the add bars while editing. */
const BORDER = 2
const EDIT_ROOM = 28
/** Distance kept from the edges of the page. */
const MARGIN = 32
const MARGIN_NARROW = 12
const NARROW_PAGE = 640

function firstRowCells(table: PMNode): CellWidths[] {
  const cells: CellWidths[] = []
  table.firstChild?.forEach((cell) => {
    const { colspan, colwidth } = cell.attrs as { colspan?: unknown; colwidth?: unknown }
    cells.push({
      colspan: typeof colspan === "number" ? colspan : 1,
      colwidth: Array.isArray(colwidth) ? (colwidth as number[]) : null,
    })
  })
  return cells
}

/** The text column: the editor's box without its side padding. */
function textColumn(view: EditorView): Span {
  const rect = view.dom.getBoundingClientRect()
  const style = getComputedStyle(view.dom)
  return {
    left: rect.left + (parseFloat(style.paddingLeft) || 0),
    right: rect.right - (parseFloat(style.paddingRight) || 0),
  }
}

/**
 * The part of the page a wide table may use: the nearest scrolling parent
 * (the window when there is none), without a margin and without anything
 * marked `data-wide-avoid` beside the text column, such as the outline rail.
 */
function usableArea(view: EditorView, column: Span): Span {
  const parent = scrollParents(view.dom)[0]
  let left = 0
  let right = document.documentElement.clientWidth
  if (parent && parent !== document.documentElement && parent !== document.body) {
    const rect = parent.getBoundingClientRect()
    left = rect.left + parent.clientLeft
    right = left + parent.clientWidth
  }
  const margin = right - left < NARROW_PAGE ? MARGIN_NARROW : MARGIN
  left += margin
  right -= margin
  document.querySelectorAll("[data-wide-avoid]").forEach((el) => {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    if (rect.left >= column.right) right = Math.min(right, rect.left - MARGIN_NARROW)
    else if (rect.right <= column.left) left = Math.max(left, rect.right + MARGIN_NARROW)
  })
  return { left, right }
}

function measure(view: EditorView, cellMinWidth: number): Placed[] {
  const column = textColumn(view)
  if (column.right - column.left <= 0) return []
  const area = usableArea(view, column)
  const placed: Placed[] = []
  // Only tables at the top level: one inside a column, a callout or a toggle
  // stays in its container.
  view.state.doc.forEach((node, pos) => {
    if (node.type.name !== "table") return
    const need =
      naturalTableWidth(firstRowCells(node), cellMinWidth) +
      BORDER +
      (view.editable ? EDIT_ROOM : 0)
    const placement = placeWideTable({
      layout: toTableLayout(node.attrs.layout),
      need,
      column,
      area,
    })
    if (placement) placed.push({ pos, ...placement })
  })
  return placed
}

export const WideTables = Extension.create<{ cellMinWidth: number }>({
  name: "wideTables",

  addOptions() {
    return { cellMinWidth: 120 }
  },

  addProseMirrorPlugins() {
    const { cellMinWidth } = this.options
    return [
      new Plugin<WideState>({
        key: wideTablesKey,
        state: {
          init: () => ({ placed: [], key: "[]" }),
          apply(tr, value) {
            const next = tr.getMeta(wideTablesKey) as WideState | undefined
            if (next) return next
            if (!tr.docChanged) return value
            // Follow the tables until the next measurement.
            const placed = value.placed.map((p) => ({ ...p, pos: tr.mapping.map(p.pos) }))
            return { placed, key: JSON.stringify(placed) }
          },
        },
        props: {
          decorations(state) {
            const value = wideTablesKey.getState(state)
            if (!value || value.placed.length === 0) return null
            const decorations: Decoration[] = []
            for (const { pos, width, offset } of value.placed) {
              const node = state.doc.nodeAt(pos)
              if (node?.type.name !== "table") continue
              decorations.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  "data-wide": "",
                  style: `width: ${width}px; max-width: none; margin-left: ${offset}px`,
                })
              )
            }
            return DecorationSet.create(state.doc, decorations)
          },
        },
        view(view) {
          let frame = 0
          const run = () => {
            frame = 0
            if (view.isDestroyed) return
            const placed = measure(view, cellMinWidth)
            const key = JSON.stringify(placed)
            if (key === wideTablesKey.getState(view.state)?.key) return
            view.dispatch(
              view.state.tr.setMeta(wideTablesKey, { placed, key }).setMeta("addToHistory", false)
            )
          }
          const schedule = () => {
            if (!frame) frame = requestAnimationFrame(run)
          }

          // The text column and the page change size with the window, the
          // sidebar and the outline rail.
          const observer =
            typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule)
          observer?.observe(view.dom)
          const parent = scrollParents(view.dom)[0]
          if (parent) observer?.observe(parent)
          window.addEventListener("resize", schedule)
          schedule()

          return {
            update(updated, previous) {
              if (updated.state.doc !== previous.doc) schedule()
            },
            destroy() {
              if (frame) cancelAnimationFrame(frame)
              observer?.disconnect()
              window.removeEventListener("resize", schedule)
            },
          }
        },
      }),
    ]
  },
})
