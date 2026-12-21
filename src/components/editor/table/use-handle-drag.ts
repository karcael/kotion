"use client"

import { useRef } from "react"
import type { Editor } from "@tiptap/react"
import {
  columnRanges,
  rowElements,
  tableElements,
  type Box,
  type TableTarget,
} from "./table-dom"
import { placeBox } from "./table-layout"
import { moveColumn, moveRow } from "./table-ops"

export type Axis = "row" | "col"

/** Pointer travel that turns a press on a handle into a drag. */
const DRAG_THRESHOLD = 4

interface DragState {
  axis: Axis
  target: TableTarget
  from: number
  to: number
  startX: number
  startY: number
  pointerId: number
  active: boolean
}

interface HandleDragOptions {
  editor: Editor
  /** The cell the handles point at when a press starts. */
  getTarget: () => TableTarget | null
  /** Called when a drag starts (with its row or column) and when it ends. */
  onDragChange: (drag: { axis: Axis; target: TableTarget } | null) => void
}

/**
 * Dragging a row or column handle moves the row or column; a line shows
 * where it lands. A press without travel stays a click, which opens the
 * handle's menu.
 */
export function useHandleDrag({ editor, getTarget, onDragChange }: HandleDragOptions) {
  const dragRef = useRef<DragState | null>(null)
  const suppressClickRef = useRef(false)
  const dropLineRef = useRef<HTMLDivElement>(null)

  /** Where the dragged row or column would land, and the line marking it. */
  const findDrop = (drag: DragState, x: number, y: number): { to: number; line: Box | null } => {
    const { tablePos } = drag.target
    const els = tableElements(editor.view, tablePos)
    if (!els) return { to: drag.from, line: null }
    const tableBox = els.table.getBoundingClientRect()
    const wrapperBox = els.wrapper.getBoundingClientRect()

    if (drag.axis === "row") {
      const rows = rowElements(els).map((r) => r.getBoundingClientRect())
      const index = rows.findIndex((r) => y < r.bottom)
      const to = index === -1 ? rows.length - 1 : index
      if (to === drag.from || !moveRow(tablePos, drag.from, to)(editor.state)) {
        return { to: drag.from, line: null }
      }
      const lineY = to > drag.from ? rows[to].bottom : rows[to].top
      return {
        to,
        line: {
          left: Math.max(tableBox.left, wrapperBox.left),
          right: Math.min(tableBox.right, wrapperBox.right),
          top: lineY - 1,
          bottom: lineY + 1,
        },
      }
    }

    const cols = columnRanges(editor.view, tablePos)
    const index = cols.findIndex((c) => x < c.right)
    const to = index === -1 ? cols.length - 1 : index
    if (to === drag.from || !moveColumn(tablePos, drag.from, to)(editor.state)) {
      return { to: drag.from, line: null }
    }
    const lineX = to > drag.from ? cols[to].right : cols[to].left
    return {
      to,
      line: { left: lineX - 1, right: lineX + 1, top: tableBox.top, bottom: tableBox.bottom },
    }
  }

  const finish = (apply: boolean) => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag?.active) return
    // The click that follows the release must not open the menu.
    suppressClickRef.current = true
    setTimeout(() => {
      suppressClickRef.current = false
    }, 0)
    placeBox(dropLineRef.current, null)
    onDragChange(null)
    if (apply && drag.to !== drag.from && !editor.isDestroyed) {
      const { tablePos } = drag.target
      const command =
        drag.axis === "row"
          ? moveRow(tablePos, drag.from, drag.to)
          : moveColumn(tablePos, drag.from, drag.to)
      command(editor.state, editor.view.dispatch)
      editor.view.focus()
    }
  }

  const handlers = (axis: Axis) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      const target = getTarget()
      if (e.button !== 0 || !target) return
      const from = axis === "row" ? target.row : target.col
      dragRef.current = {
        axis,
        target,
        from,
        to: from,
        startX: e.clientX,
        startY: e.clientY,
        pointerId: e.pointerId,
        active: false,
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      if (!drag.active) {
        const travel = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY)
        if (travel < DRAG_THRESHOLD) return
        drag.active = true
        try {
          // Keeps the moves coming when the pointer leaves the small handle.
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // The pointer is already gone; the release ends the drag anyway.
        }
        onDragChange({ axis: drag.axis, target: drag.target })
      }
      try {
        const { to, line } = findDrop(drag, e.clientX, e.clientY)
        drag.to = to
        placeBox(dropLineRef.current, line)
      } catch {
        // The table changed under the drag; keep the row where it was.
        drag.to = drag.from
        placeBox(dropLineRef.current, null)
      }
    },
    onPointerUp: () => finish(true),
    onPointerCancel: () => finish(false),
  })

  return {
    dropLineRef,
    handlers,
    /** True during the click that ends a drag; that click must not open the menu. */
    isDragClick: () => suppressClickRef.current,
  }
}
