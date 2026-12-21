"use client"

import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import { createPortal, flushSync } from "react-dom"
import { autoUpdate } from "@floating-ui/dom"
import { useEditorState, type Editor } from "@tiptap/react"
import type { Transaction } from "@tiptap/pm/state"
import { CellSelection, TableMap } from "@tiptap/pm/tables"
import { GripHorizontal, GripVertical, Plus } from "lucide-react"
import { IconButton } from "@/components/ui/button"
import type { MenuTriggerProps } from "@/components/ui/menu"
import { ConfirmModal } from "@/components/confirm-modal"
import { cn } from "@/lib/utils"
import { CellToolbar } from "./table/cell-toolbar"
import { ColumnMenu, RowMenu } from "./table/handle-menus"
import {
  sameTarget,
  scrollParents,
  selectedCellsBox,
  selectionTarget,
  tableElements,
  targetFromElement,
  type TableTarget,
} from "./table/table-dom"
import {
  GAP,
  HANDLE_SHORT,
  hidePlaced,
  layoutControls,
  placeAbove,
  placeBox,
} from "./table/table-layout"
import {
  deleteTableAt,
  insertColumnAt,
  insertRowAt,
  selectCellAt,
  tableAt,
} from "./table/table-ops"
import { useHandleDrag, type Axis } from "./table/use-handle-drag"

const keepEditorFocus = (e: React.MouseEvent) => e.preventDefault()

/**
 * Table controls: a handle on the row and one on the column under the pointer
 * (or the cursor) that open the row and column menus or drag the row or
 * column to a new place, bars below and right of the table that add a row or
 * a column, and a small toolbar over a cell selection to merge or split
 * cells. Shift and F10 in a cell moves the focus to the controls.
 *
 * Everything floats above the page and follows the table while the page or
 * the table scrolls. Render it once per editor; it hides itself in read-only
 * mode.
 */
export function TableMenu({ editor }: { editor: Editor }) {
  const editable = useEditorState({
    editor,
    selector: (ctx) => ctx.editor.isEditable,
  })
  if (!editable) return null
  return <TableControls editor={editor} />
}

function TableControls({ editor }: { editor: Editor }) {
  const { selection, focused, cells } = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const state = ed.state
      const target = selectionTarget(state)
      const merged =
        !!target && (target.rowEnd - target.row > 1 || target.colEnd - target.col > 1)
      const multiple =
        state.selection instanceof CellSelection && state.selection.ranges.length > 1
      return {
        selection: target,
        focused: ed.isFocused,
        cells:
          target && (multiple || merged)
            ? { canMerge: ed.can().mergeCells(), canSplit: ed.can().splitCell() }
            : null,
      }
    },
  })

  const [hover, setHover] = useState<TableTarget | null>(null)
  // The target stays put while a menu is open or a handle is dragged.
  const [frozen, setFrozen] = useState<TableTarget | null>(null)
  const [openMenu, setOpenMenu] = useState<Axis | null>(null)
  const [dragAxis, setDragAxis] = useState<Axis | null>(null)
  const [controlsFocused, setControlsFocused] = useState(false)
  const [pressing, setPressing] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<number | null>(null)
  const [, refresh] = useReducer((n: number) => n + 1, 0)

  const target = frozen ?? hover ?? (focused || controlsFocused ? selection : null)
  const showCells = !!cells && (focused || controlsFocused) && !pressing && !dragAxis

  const rootRef = useRef<HTMLDivElement>(null)
  const rowHandleRef = useRef<HTMLButtonElement | null>(null)
  const colHandleRef = useRef<HTMLButtonElement | null>(null)
  const addRowRef = useRef<HTMLButtonElement>(null)
  const addColRef = useRef<HTMLButtonElement>(null)
  const cellsBarRef = useRef<HTMLDivElement>(null)
  const parentsRef = useRef<{ wrapper: Element; parents: Element[] } | null>(null)

  // Latest values for listeners that live longer than one render.
  const live = useRef({ target, hover, showCells, openMenu, dragAxis })
  // eslint-disable-next-line react-hooks/refs -- latest-value ref, read by listeners outside render
  live.current = { target, hover, showCells, openMenu, dragAxis }

  const drag = useHandleDrag({
    editor,
    getTarget: () => live.current.target,
    onDragChange: (state) => {
      setFrozen(state?.target ?? null)
      setDragAxis(state?.axis ?? null)
    },
  })

  /** Writes the position of every control; hides the ones out of view. */
  const update = useCallback(() => {
    const controls = [rowHandleRef, colHandleRef, addRowRef, addColRef]
    const hideAll = () => {
      controls.forEach((ref) => placeBox(ref.current, null))
      if (cellsBarRef.current) hidePlaced(cellsBarRef.current)
    }
    try {
      const t = live.current.target
      if (!t || editor.isDestroyed) return hideAll()
      const view = editor.view
      const els = tableElements(view, t.tablePos)
      if (!els) return hideAll()
      if (parentsRef.current?.wrapper !== els.wrapper) {
        parentsRef.current = { wrapper: els.wrapper, parents: scrollParents(els.wrapper) }
      }
      const layout = layoutControls(view, t, parentsRef.current.parents)
      if (!layout) return hideAll()
      placeBox(rowHandleRef.current, layout.rowHandle)
      placeBox(colHandleRef.current, layout.colHandle)
      placeBox(addRowRef.current, layout.addRow)
      placeBox(addColRef.current, layout.addColumn)
      if (cellsBarRef.current) {
        const box = live.current.showCells ? selectedCellsBox(view) : null
        placeAbove(cellsBarRef.current, box, layout.area, layout.table)
      }
    } catch {
      // The view can be torn down between a scroll event and this frame.
      hideAll()
    }
  }, [editor])

  // Follow the table while the page or the table scrolls or resizes.
  const tablePos = target?.tablePos ?? null
  useEffect(() => {
    if (tablePos === null || !rootRef.current) return
    let table: HTMLTableElement | null = null
    try {
      table = tableElements(editor.view, tablePos)?.table ?? null
    } catch {
      return
    }
    if (!table) return
    return autoUpdate(table, rootRef.current, update, { animationFrame: false })
  }, [editor, tablePos, update])

  // Reposition after every render that may have moved a control.
  useEffect(() => {
    update()
  })

  // Pointer, keyboard and document listeners.
  useEffect(() => {
    let dom: HTMLElement
    try {
      dom = editor.view.dom
    } catch {
      return
    }

    // The controls stay while the pointer moves from the table to them.
    const nearTable = (t: TableTarget, x: number, y: number) => {
      const els = tableElements(editor.view, t.tablePos)
      if (!els) return false
      const box = els.wrapper.getBoundingClientRect()
      return (
        x >= box.left - HANDLE_SHORT &&
        x <= box.right &&
        y >= box.top - GAP - HANDLE_SHORT - 4 &&
        y <= box.bottom
      )
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || live.current.dragAxis) return
      const el = e.target instanceof Element ? e.target : null
      if (!el || rootRef.current?.contains(el)) return
      const cell = el.closest("td, th")
      if (cell && dom.contains(cell)) {
        const next = targetFromElement(editor.view, cell)
        if (next) {
          setHover((current) => (sameTarget(current, next) ? current : next))
          return
        }
      }
      const current = live.current.hover
      if (current && !nearTable(current, e.clientX, e.clientY)) setHover(null)
    }
    const onPointerLeave = () => setHover(null)
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 0 && e.target instanceof Node && dom.contains(e.target)) {
        setPressing(true)
      }
    }
    const onPointerUp = () => setPressing(false)

    // Shift and F10 (or the menu key) in a cell: move the focus to the
    // controls of that cell, the cell toolbar first when it shows.
    const onKeyDown = (e: KeyboardEvent) => {
      const isMenuKey = (e.key === "F10" && e.shiftKey) || e.key === "ContextMenu"
      if (!isMenuKey || !selectionTarget(editor.state)) return
      e.preventDefault()
      flushSync(() => {
        setHover(null)
        setControlsFocused(true)
      })
      const firstTool = cellsBarRef.current?.querySelector<HTMLButtonElement>(
        "button:not([disabled])"
      )
      const focusTarget = live.current.showCells && firstTool ? firstTool : rowHandleRef.current
      focusTarget?.focus()
    }

    // Keep every stored table position valid while the document changes.
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.docChanged) {
        const remap = (t: TableTarget | null): TableTarget | null => {
          if (!t) return t
          const pos = transaction.mapping.map(t.tablePos)
          const table = tableAt(transaction.doc, pos)
          if (!table) return null
          const map = TableMap.get(table)
          if (t.row >= map.height || t.col >= map.width) return null
          const rect = map.findCell(map.map[t.row * map.width + t.col])
          const next = {
            tablePos: pos,
            row: rect.top,
            col: rect.left,
            rowEnd: rect.bottom,
            colEnd: rect.right,
          }
          return sameTarget(next, t) ? t : next
        }
        setHover(remap)
        setFrozen(remap)
        setPendingDelete((pos) => {
          if (pos === null) return pos
          const mapped = transaction.mapping.map(pos)
          return tableAt(transaction.doc, mapped) ? mapped : null
        })
        // Open menus read the document while rendering.
        if (live.current.openMenu) refresh()
      }
      update()
    }

    document.addEventListener("pointermove", onPointerMove, { passive: true })
    document.documentElement.addEventListener("pointerleave", onPointerLeave)
    dom.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("pointerup", onPointerUp)
    document.addEventListener("pointercancel", onPointerUp)
    dom.addEventListener("keydown", onKeyDown)
    editor.on("transaction", onTransaction)
    return () => {
      document.removeEventListener("pointermove", onPointerMove)
      document.documentElement.removeEventListener("pointerleave", onPointerLeave)
      dom.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("pointerup", onPointerUp)
      document.removeEventListener("pointercancel", onPointerUp)
      dom.removeEventListener("keydown", onKeyDown)
      editor.off("transaction", onTransaction)
    }
  }, [editor, update])

  const focusEditor = () => {
    if (!editor.isDestroyed) editor.view.focus()
  }

  /** Adds a row or column at the end and puts the cursor in its first cell. */
  const append = (axis: Axis) => () => {
    // eslint-disable-next-line react-hooks/refs -- read on click, not during render
    const t = live.current.target
    const table = t ? tableAt(editor.state.doc, t.tablePos) : null
    if (!t || !table) return
    const { width, height } = TableMap.get(table)
    const { dispatch } = editor.view
    if (axis === "row") {
      if (insertRowAt(t.tablePos, height)(editor.state, dispatch)) {
        selectCellAt(t.tablePos, height, 0)(editor.state, dispatch)
      }
    } else if (insertColumnAt(t.tablePos, width)(editor.state, dispatch)) {
      selectCellAt(t.tablePos, 0, width)(editor.state, dispatch)
    }
    focusEditor()
  }

  const confirmDelete = () => {
    const pos = pendingDelete
    setPendingDelete(null)
    if (pos !== null && deleteTableAt(pos)(editor.state, editor.view.dispatch)) {
      focusEditor()
    }
  }

  const menuOpenChange = (axis: Axis) => (open: boolean) => {
    setOpenMenu(open ? axis : null)
    setFrozen(open ? live.current.target : null)
  }

  /** Renders a handle as the trigger of its menu. */
  const handle = (axis: Axis) => {
    const isColumn = axis === "col"
    // eslint-disable-next-line react-hooks/refs -- the refs are only set from the callback ref below
    const ownRef = isColumn ? colHandleRef : rowHandleRef
    // eslint-disable-next-line react/display-name -- a render callback for Menu, not a component
    return (props: MenuTriggerProps, open: boolean) => (
      <IconButton
        ref={(el) => {
          props.ref.current = el
          ownRef.current = el
        }}
        aria-haspopup={props["aria-haspopup"]}
        aria-expanded={props["aria-expanded"]}
        onClick={(e) => {
          if (drag.isDragClick()) return
          props.onClick(e)
        }}
        label={isColumn ? "Sütunu Taşı ya da Menüyü Aç" : "Satırı Taşı ya da Menüyü Aç"}
        icon={isColumn ? GripHorizontal : GripVertical}
        iconClassName="h-3 w-3"
        onMouseDown={keepEditorFocus}
        {...drag.handlers(axis)}
        className={cn(
          "invisible fixed z-30 touch-none rounded-[4px] border border-border bg-muted shadow-sm hover:bg-muted hover:text-foreground",
          "cursor-grab active:cursor-grabbing",
          // A larger hit area than the drawn handle, more so on touch screens.
          "before:absolute before:-inset-1 before:content-[''] pointer-coarse:before:-inset-3",
          (open || dragAxis === axis) && "text-foreground ring-2 ring-ring/40"
        )}
      />
    )
  }

  const addBarClass =
    "invisible fixed z-30 rounded-md border border-dashed border-input hover:bg-foreground/[0.04]"

  if (typeof document === "undefined") return null

  return (
    <>
      {createPortal(
        <div
          ref={rootRef}
          data-table-controls=""
          onFocus={() => setControlsFocused(true)}
          onBlur={(e) => {
            const next = e.relatedTarget
            if (!(next instanceof Node) || !rootRef.current?.contains(next)) {
              setControlsFocused(false)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !e.defaultPrevented) {
              e.preventDefault()
              focusEditor()
            }
          }}
        >
          {target && (
            <>
              <RowMenu
                editor={editor}
                target={target}
                trigger={handle("row")}
                onOpenChange={menuOpenChange("row")}
                onDeleteTable={() => setPendingDelete(target.tablePos)}
              />
              <ColumnMenu
                editor={editor}
                target={target}
                trigger={handle("col")}
                onOpenChange={menuOpenChange("col")}
                onDeleteTable={() => setPendingDelete(target.tablePos)}
              />
              <IconButton
                ref={addRowRef}
                label="Satır Ekle"
                icon={Plus}
                iconClassName="h-3.5 w-3.5"
                onMouseDown={keepEditorFocus}
                onClick={append("row")}
                className={addBarClass}
              />
              <IconButton
                ref={addColRef}
                label="Sütun Ekle"
                icon={Plus}
                iconClassName="h-3.5 w-3.5"
                onMouseDown={keepEditorFocus}
                onClick={append("col")}
                className={addBarClass}
              />
            </>
          )}

          {showCells && cells && (
            <CellToolbar
              ref={cellsBarRef}
              editor={editor}
              canMerge={cells.canMerge}
              canSplit={cells.canSplit}
            />
          )}

          <div
            ref={drag.dropLineRef}
            aria-hidden="true"
            className="pointer-events-none invisible fixed z-30 rounded-full bg-accent"
          />
        </div>,
        document.body
      )}

      {pendingDelete !== null && (
        <ConfirmModal
          message="Tabloyu silmek istediğine emin misin?"
          confirmLabel="Sil"
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </>
  )
}
