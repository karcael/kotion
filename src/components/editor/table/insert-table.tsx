"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import type { Placement } from "@floating-ui/dom"
import type { Editor } from "@tiptap/react"
import { Popover } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { clampTableSize } from "./table-ops"

/** Size the picker starts with, as the slash menu used to insert. */
const DEFAULT_SIZE = { rows: 3, cols: 3 }
/** The grid shows at least this many cells and grows one past the choice. */
const MIN_GRID = { rows: 5, cols: 6 }
const MAX_GRID = 10

/**
 * Inserts a table with a header row at the cursor and puts the cursor in its
 * first cell. Sizes are kept between 1 and 20.
 */
function insertTable(editor: Editor, rows: number, cols: number): boolean {
  const size = clampTableSize(rows, cols)
  return editor
    .chain()
    .focus()
    .insertTable({ rows: size.rows, cols: size.cols, withHeaderRow: true })
    .run()
}

const tableSizeLabel = (rows: number, cols: number) =>
  `${cols} sütun, ${rows} satır`

interface TableSizePickerProps {
  /** Element the picker opens next to. */
  anchor: React.RefObject<HTMLElement | null>
  onSelect: (rows: number, cols: number) => void
  onClose: () => void
  placement?: Placement
}

/**
 * Grid for choosing the size of a new table. The pointer or the arrow keys
 * pick the size, a click or Enter confirms, Escape closes.
 */
function TableSizePicker({
  anchor,
  onSelect,
  onClose,
  placement = "bottom-start",
}: TableSizePickerProps) {
  const [size, setSize] = useState(DEFAULT_SIZE)
  const gridRef = useRef<HTMLDivElement>(null)
  const labelId = useId()

  useEffect(() => {
    gridRef.current?.focus()
  }, [])

  const shown = {
    rows: Math.min(MAX_GRID, Math.max(MIN_GRID.rows, size.rows + 1)),
    cols: Math.min(MAX_GRID, Math.max(MIN_GRID.cols, size.cols + 1)),
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }
    if (e.key in step) {
      e.preventDefault()
      const [dRows, dCols] = step[e.key]
      setSize((s) => ({
        rows: Math.min(MAX_GRID, Math.max(1, s.rows + dRows)),
        cols: Math.min(MAX_GRID, Math.max(1, s.cols + dCols)),
      }))
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      onSelect(size.rows, size.cols)
    }
  }

  const cells = useMemo(() => {
    const list: { row: number; col: number }[] = []
    for (let row = 1; row <= shown.rows; row++) {
      for (let col = 1; col <= shown.cols; col++) list.push({ row, col })
    }
    return list
  }, [shown.rows, shown.cols])

  return (
    <Popover
      anchor={anchor}
      onClose={onClose}
      placement={placement}
      role="dialog"
      label="Tablo Boyutu"
      className="flex flex-col gap-2.5 p-3"
    >
      <div
        ref={gridRef}
        tabIndex={0}
        role="group"
        aria-label="Tablo Boyutu"
        aria-describedby={labelId}
        onKeyDown={handleKeyDown}
        className="grid w-max gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
        style={{ gridTemplateColumns: `repeat(${shown.cols}, auto)` }}
      >
        {cells.map(({ row, col }) => {
          const on = row <= size.rows && col <= size.cols
          return (
            <span
              key={`${row}-${col}`}
              aria-hidden="true"
              onPointerEnter={() => setSize({ rows: row, cols: col })}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(row, col)}
              className={cn(
                "h-5 w-5 cursor-pointer rounded-[3px] border transition-colors pointer-coarse:h-7 pointer-coarse:w-7",
                on ? "border-accent bg-accent-soft" : "border-input bg-background"
              )}
            />
          )
        })}
      </div>
      <p id={labelId} aria-live="polite" className="text-sm tabular-nums">
        {tableSizeLabel(size.rows, size.cols)}
      </p>
    </Popover>
  )
}

interface TableInsertPickerProps {
  editor: Editor
  onClose: () => void
}

/**
 * The size picker opened under the block holding the cursor; choosing a size
 * inserts the table there. For the slash menu's "Tablo" item: remove the
 * typed command first, then render this until it calls `onClose`.
 */
export function TableInsertPicker({ editor, onClose }: TableInsertPickerProps) {
  const anchor = useRef<HTMLElement | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const { node } = editor.view.domAtPos(editor.state.selection.from)
      const el = node instanceof HTMLElement ? node : node.parentElement
      anchor.current =
        el?.closest<HTMLElement>("p, h1, h2, h3, h4, h5, h6, li, td, th") ??
        editor.view.dom
    } catch {
      // The selection can point outside the rendered document for a moment.
      anchor.current = editor.view.dom
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the picker once its anchor is measured
    setReady(true)
  }, [editor])

  const close = () => {
    onClose()
    editor.commands.focus()
  }

  if (!ready) return null
  return (
    <TableSizePicker
      anchor={anchor}
      onSelect={(rows, cols) => {
        onClose()
        insertTable(editor, rows, cols)
      }}
      onClose={close}
    />
  )
}
