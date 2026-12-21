"use client"

import type { Editor } from "@tiptap/react"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Columns2, Columns3, Columns4, Minus, Plus, Rows3 } from "lucide-react"
import { IconButton } from "@/components/ui/button"
import { MAX_COLUMNS, MIN_COLUMNS } from "./extensions/columns"

interface ColumnsMenuProps {
  editor: Editor
}

const LAYOUTS = [
  { count: 2, icon: Columns2, label: "2 Sütun" },
  { count: 3, icon: Columns3, label: "3 Sütun" },
  { count: 4, icon: Columns4, label: "4 Sütun" },
]

const isEmptyParagraph = (node: PMNode) =>
  node.type.name === "paragraph" && node.content.size === 0

/** The columns block around the selection. */
function findColumns(editor: Editor): { node: PMNode; pos: number } | null {
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name === "columns") return { node, pos: $from.before(depth) }
  }
  return null
}

/**
 * Changes the number of columns. Removing columns moves their content to the
 * end of the last remaining column, so nothing is lost.
 */
function setColumnCount(editor: Editor, count: number) {
  const found = findColumns(editor)
  if (!found || !editor.isEditable) return
  const { node, pos } = found
  const current = node.childCount
  if (count === current || count < MIN_COLUMNS || count > MAX_COLUMNS) return

  const { state } = editor
  const { schema } = state
  const tr = state.tr

  if (count > current) {
    const fresh: PMNode[] = []
    for (let i = current; i < count; i++) {
      const column = schema.nodes.column.createAndFill()
      if (column) fresh.push(column)
    }
    tr.insert(pos + node.nodeSize - 1, fresh)
  } else {
    const moved: PMNode[] = []
    for (let i = count; i < current; i++) {
      node.child(i).forEach((block) => {
        if (!isEmptyParagraph(block)) moved.push(block)
      })
    }

    // Start and end of the last column that stays.
    let lastStart = pos + 1
    for (let i = 0; i < count - 1; i++) lastStart += node.child(i).nodeSize
    const last = node.child(count - 1)
    const lastEnd = lastStart + last.nodeSize

    tr.delete(lastEnd, pos + node.nodeSize - 1)
    if (moved.length > 0) {
      const lastIsEmpty = last.childCount === 1 && isEmptyParagraph(last.child(0))
      if (lastIsEmpty) tr.replaceWith(lastStart + 1, lastEnd - 1, moved)
      else tr.insert(lastEnd - 1, moved)
    }
  }

  // Stored widths belong to the old column count.
  tr.setNodeMarkup(pos, undefined, { ...node.attrs, count, widths: null })
  editor.view.dispatch(tr)
}

/** Replaces the columns block with the blocks of its columns. */
function removeColumns(editor: Editor) {
  const found = findColumns(editor)
  if (!found || !editor.isEditable) return
  const { node, pos } = found

  const blocks: PMNode[] = []
  node.forEach((column) => column.forEach((block) => blocks.push(block)))

  const tr = editor.state.tr.replaceWith(pos, pos + node.nodeSize, blocks)
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
}

export function ColumnsMenu({ editor }: ColumnsMenuProps) {
  const count = findColumns(editor)?.node.childCount ?? 0
  // Buttons must not take the focus (and the selection) from the editor.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault()

  return (
    <div
      role="toolbar"
      aria-label="Sütunlar"
      className="animate-scale-in flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-xl"
    >
      {LAYOUTS.map((layout) => (
        <IconButton
          key={layout.count}
          size="sm"
          icon={layout.icon}
          label={layout.label}
          aria-pressed={count === layout.count}
          onMouseDown={keepFocus}
          onClick={() => setColumnCount(editor, layout.count)}
          className={count === layout.count ? "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent" : undefined}
        />
      ))}

      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />

      <IconButton
        size="sm"
        icon={Plus}
        label="Sütun Ekle"
        disabled={count >= MAX_COLUMNS}
        onMouseDown={keepFocus}
        onClick={() => setColumnCount(editor, count + 1)}
      />
      <IconButton
        size="sm"
        icon={Minus}
        label="Sütun Çıkar"
        disabled={count <= MIN_COLUMNS}
        onMouseDown={keepFocus}
        onClick={() => setColumnCount(editor, count - 1)}
      />

      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />

      <IconButton
        size="sm"
        icon={Rows3}
        label="Sütun Düzenini Kaldır"
        onMouseDown={keepFocus}
        onClick={() => removeColumns(editor)}
      />
    </div>
  )
}
