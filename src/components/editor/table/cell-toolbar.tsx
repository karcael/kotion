"use client"

import { forwardRef } from "react"
import type { Editor } from "@tiptap/react"
import { TableCellsMerge, TableCellsSplit } from "lucide-react"
import { Button } from "@/components/ui/button"

interface CellToolbarProps {
  editor: Editor
  canMerge: boolean
  canSplit: boolean
}

const keepEditorFocus = (e: React.MouseEvent) => e.preventDefault()

/**
 * Merge and split buttons shown over a cell selection or a merged cell. The
 * parent places it (it starts hidden); the buttons leave the editor focused
 * so the selection survives the click.
 */
export const CellToolbar = forwardRef<HTMLDivElement, CellToolbarProps>(function CellToolbar(
  { editor, canMerge, canSplit },
  ref
) {
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Hücre Seçimi"
      className="invisible fixed z-30 flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
    >
      <Button
        variant="ghost"
        size="sm"
        icon={TableCellsMerge}
        disabled={!canMerge}
        onMouseDown={keepEditorFocus}
        onClick={() => editor.chain().focus().mergeCells().run()}
      >
        Hücreleri Birleştir
      </Button>
      <Button
        variant="ghost"
        size="sm"
        icon={TableCellsSplit}
        disabled={!canSplit}
        onMouseDown={keepEditorFocus}
        onClick={() => editor.chain().focus().splitCell().run()}
      >
        Hücreyi Ayır
      </Button>
    </div>
  )
})
