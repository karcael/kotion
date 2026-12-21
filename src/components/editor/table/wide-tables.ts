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

// Display settings of tables that need the page around them.
//
// Wide tables: a table that needs more room than the text column reaches
// into the free space beside it. The placement is measured from the page (text column, usable
// area) and from the table's stored column widths, never from the table's own
// box, so applying it cannot change the next measurement. It is applied as a
// node decoration, which works with and without the table's node view
// (editable and read-only pages).
//
// Pinned first row and first column: the wrapper gets `data-pin-row` and
// `data-pin-column` and CSS does the rest (table.css). The first column is
// plain `position: sticky` inside the wrapper. The first row cannot be,
// because the wrapper scrolls sideways and would become its sticky box, so
// the row is moved down by the distance its table has scrolled past the top
// of the page. That distance changes on every scroll frame, so it is not
// kept in the document view: each pinned table reads its own custom property
// (`--pin-y-<n>`), which is written on the editor's parent element.

interface Placed {
  pos: number
  wide: WidePlacement | null
  pinRow: boolean
  pinColumn: boolean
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

const pinVariable = (index: number) => `--pin-y-${index}`

/**
 * Writes how far each pinned first row has to move down: the distance its
 * table has scrolled past the top of the page, but never so far that the row
 * leaves its table.
 */
function syncPinnedRows(view: EditorView, placed: Placed[], written: { count: number }) {
  const host = view.dom.parentElement
  if (!host) return
  const parent = scrollParents(view.dom)[0]
  const pageTop =
    parent && parent !== document.documentElement && parent !== document.body
      ? parent.getBoundingClientRect().top
      : 0
  let index = 0
  for (const { pos, pinRow } of placed) {
    if (!pinRow) continue
    const dom = view.nodeDOM(pos)
    const table = dom instanceof HTMLElement ? dom.querySelector("table") : null
    const firstRow = table?.rows[0]
    let shift = 0
    if (table && firstRow) {
      const box = table.getBoundingClientRect()
      const room = box.height - firstRow.offsetHeight * 2
      shift = Math.max(0, Math.min(pageTop - box.top, room))
    }
    host.style.setProperty(pinVariable(index++), `${Math.round(shift)}px`)
  }
  for (let i = index; i < written.count; i++) host.style.removeProperty(pinVariable(i))
  written.count = index
}

function measure(view: EditorView, cellMinWidth: number): Placed[] {
  const column = textColumn(view)
  if (column.right - column.left <= 0) return []
  const area = usableArea(view, column)
  const placed: Placed[] = []
  const doc = view.state.doc
  doc.descendants((node, pos, parent) => {
    if (node.type.name !== "table") return true
    // Only tables at the top level widen: one inside a column, a callout or
    // a toggle stays in its container.
    let wide: WidePlacement | null = null
    if (parent === doc) {
      const need =
        naturalTableWidth(firstRowCells(node), cellMinWidth) +
        BORDER +
        (view.editable ? EDIT_ROOM : 0)
      wide = placeWideTable({ layout: toTableLayout(node.attrs.layout), need, column, area })
    }
    const pinRow = node.attrs.pinRow === true
    const pinColumn = node.attrs.pinColumn === true
    if (wide || pinRow || pinColumn) placed.push({ pos, wide, pinRow, pinColumn })
    return false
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
            let pinned = 0
            for (const { pos, wide, pinRow, pinColumn } of value.placed) {
              const node = state.doc.nodeAt(pos)
              if (node?.type.name !== "table") continue
              const attrs: Record<string, string> = {}
              const style: string[] = []
              if (wide) {
                attrs["data-wide"] = ""
                style.push(
                  `width: ${wide.width}px`,
                  "max-width: none",
                  `margin-left: ${wide.offset}px`
                )
              }
              if (pinColumn) attrs["data-pin-column"] = ""
              if (pinRow) {
                attrs["data-pin-row"] = ""
                style.push(`--pin-y: var(${pinVariable(pinned++)}, 0px)`)
              }
              if (style.length > 0) attrs.style = style.join("; ")
              decorations.push(Decoration.node(pos, pos + node.nodeSize, attrs))
            }
            return DecorationSet.create(state.doc, decorations)
          },
        },
        view(view) {
          let frame = 0
          let pinFrame = 0
          const written = { count: 0 }
          const syncPins = () => {
            pinFrame = 0
            if (view.isDestroyed) return
            syncPinnedRows(view, wideTablesKey.getState(view.state)?.placed ?? [], written)
          }
          const schedulePins = () => {
            if (!pinFrame) pinFrame = requestAnimationFrame(syncPins)
          }
          const run = () => {
            frame = 0
            if (view.isDestroyed) return
            const placed = measure(view, cellMinWidth)
            const key = JSON.stringify(placed)
            if (key !== wideTablesKey.getState(view.state)?.key) {
              view.dispatch(
                view.state.tr
                  .setMeta(wideTablesKey, { placed, key })
                  .setMeta("addToHistory", false)
              )
            }
            schedulePins()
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
          // The outline rail appears and disappears beside the text column
          // without resizing it, which no resize observer reports. Changes
          // inside the editor are left out: those arrive through `update`.
          const layoutObserver =
            typeof MutationObserver === "undefined"
              ? null
              : new MutationObserver((mutations) => {
                  if (mutations.some((m) => !view.dom.contains(m.target))) schedule()
                })
          layoutObserver?.observe(parent ?? document.body, { childList: true, subtree: true })
          window.addEventListener("resize", schedule)
          // Captured, so the scroll of any container the page sits in counts.
          window.addEventListener("scroll", schedulePins, { capture: true, passive: true })
          schedule()

          return {
            update(updated, previous) {
              if (updated.state.doc !== previous.doc) schedule()
            },
            destroy() {
              if (frame) cancelAnimationFrame(frame)
              if (pinFrame) cancelAnimationFrame(pinFrame)
              observer?.disconnect()
              layoutObserver?.disconnect()
              window.removeEventListener("resize", schedule)
              window.removeEventListener("scroll", schedulePins, { capture: true })
              const host = view.dom.parentElement
              for (let i = 0; i < written.count; i++) host?.style.removeProperty(pinVariable(i))
            },
          }
        },
      }),
    ]
  },
})
