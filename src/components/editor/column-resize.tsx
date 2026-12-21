"use client"

import { useEffect, useRef } from "react"
import type { Editor } from "@tiptap/react"
import {
  columnsTemplate,
  normalizeColumnWidths,
  resizeColumnPair,
  widthsFromPixels,
} from "@/lib/column-widths"

/** Distance from the gap between two columns that grabs it, in pixels. */
const EDGE_THRESHOLD = 12

interface ColumnResizeProps {
  editor: Editor
}

interface DragState {
  layout: HTMLElement
  index: number
  startX: number
  startWidths: number[]
  totalPx: number
  widths: number[]
}

const columnsOf = (layout: HTMLElement) =>
  Array.from(layout.children).filter((el): el is HTMLElement =>
    el.classList.contains("column-block")
  )

/** Index of the gap under the pointer (between column i and i + 1), or -1. */
function gapIndexAt(layout: HTMLElement, x: number, y: number): number {
  const cols = columnsOf(layout)
  for (let i = 0; i < cols.length - 1; i++) {
    const rect = cols[i].getBoundingClientRect()
    const next = cols[i + 1].getBoundingClientRect()
    // Stacked columns (phones) have no gap to drag.
    if (next.left < rect.right - 1) return -1
    const center = (rect.right + next.left) / 2
    if (
      Math.abs(x - center) < EDGE_THRESHOLD &&
      y >= Math.min(rect.top, next.top) &&
      y <= Math.max(rect.bottom, next.bottom)
    ) {
      return i
    }
  }
  return -1
}

/**
 * Drag the gap between two columns to change their widths. The widths are
 * shown live on the element and written to the document on release.
 */
export function ColumnResize({ editor }: ColumnResizeProps) {
  const dragRef = useRef<DragState | null>(null)
  const hoverRef = useRef<{ layout: HTMLElement; index: number } | null>(null)

  useEffect(() => {
    const setHover = (next: { layout: HTMLElement; index: number } | null) => {
      // Only reset the cursor this component set, never someone else's.
      if (!next && hoverRef.current) document.body.style.cursor = ""
      if (next) document.body.style.cursor = "col-resize"
      hoverRef.current = next
    }

    const onMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current
      if (drag) {
        drag.widths = resizeColumnPair(
          drag.startWidths,
          drag.index,
          e.clientX - drag.startX,
          drag.totalPx
        )
        drag.layout.style.gridTemplateColumns = columnsTemplate(drag.widths, drag.widths.length)
        return
      }

      if (!editor.isEditable || e.buttons !== 0) {
        if (hoverRef.current) setHover(null)
        return
      }
      const target = e.target as HTMLElement | null
      const layout = target?.closest?.<HTMLElement>(".columns-layout") ?? null
      const index = layout ? gapIndexAt(layout, e.clientX, e.clientY) : -1
      if (layout && index >= 0) setHover({ layout, index })
      else if (hoverRef.current) setHover(null)
    }

    const onMouseDown = (e: MouseEvent) => {
      const hover = hoverRef.current
      if (!hover || e.button !== 0 || !editor.isEditable) return
      e.preventDefault()
      e.stopPropagation()

      const pixels = columnsOf(hover.layout).map((c) => c.getBoundingClientRect().width)
      const startWidths = widthsFromPixels(pixels)
      if (!startWidths) return
      dragRef.current = {
        layout: hover.layout,
        index: hover.index,
        startX: e.clientX,
        startWidths,
        totalPx: pixels.reduce((sum, w) => sum + w, 0),
        widths: startWidths,
      }
      document.body.style.userSelect = "none"
    }

    const onMouseUp = () => {
      const drag = dragRef.current
      if (!drag) return
      dragRef.current = null
      document.body.style.userSelect = ""
      setHover(null)
      persist(drag)
    }

    const persist = (drag: DragState) => {
      const { view } = editor
      try {
        const pos = view.posAtDOM(drag.layout, 0)
        const $pos = view.state.doc.resolve(pos)
        for (let depth = $pos.depth; depth >= 0; depth--) {
          const node = $pos.node(depth)
          if (node.type.name !== "columns") continue
          const widths = normalizeColumnWidths(drag.widths, node.childCount)
          if (!widths) return
          view.dispatch(
            view.state.tr.setNodeMarkup($pos.before(depth), undefined, {
              ...node.attrs,
              widths,
            })
          )
          return
        }
      } catch {
        // The block went away during the drag (a remote update, for
        // example); the next render restores the stored widths.
      }
    }

    document.addEventListener("mousemove", onMouseMove)
    document.addEventListener("mousedown", onMouseDown, true)
    document.addEventListener("mouseup", onMouseUp)
    return () => {
      document.removeEventListener("mousemove", onMouseMove)
      document.removeEventListener("mousedown", onMouseDown, true)
      document.removeEventListener("mouseup", onMouseUp)
      if (hoverRef.current) document.body.style.cursor = ""
      if (dragRef.current) document.body.style.userSelect = ""
    }
  }, [editor])

  return null
}
