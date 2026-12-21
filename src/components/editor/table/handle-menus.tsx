"use client"

import type { Editor } from "@tiptap/react"
import type { Command } from "@tiptap/pm/state"
import { TableMap } from "@tiptap/pm/tables"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Grid2x2X,
  PanelLeft,
  MoveHorizontal,
  PanelTop,
  Pin,
  SquareSplitHorizontal,
  Trash2,
  type LucideIcon,
} from "lucide-react"
import { Menu, MenuItem, MenuSeparator, type MenuTriggerProps } from "@/components/ui/menu"
import { ALIGN_LABEL, nextAlign, type CellAlign } from "./cell-align"
import type { TableTarget } from "./table-dom"
import { nextTableLayout, TABLE_LAYOUT_LABEL } from "@/lib/table-width"
import {
  columnAlign,
  deleteColumnAt,
  deleteRowAt,
  duplicateRow,
  equalizeColumns,
  hasHeaderColumn,
  hasHeaderRow,
  isPinned,
  insertColumnAt,
  insertRowAt,
  moveRow,
  setColumnAlign,
  setTableLayout,
  tableAt,
  tableLayout,
  toggleHeaderColumnAt,
  toggleHeaderRowAt,
  togglePin,
} from "./table-ops"

const ALIGN_ICON: Record<CellAlign, LucideIcon> = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
}

interface HandleMenuProps {
  editor: Editor
  target: TableTarget
  /** Renders the handle that opens the menu; spread the props onto it. */
  trigger: (props: MenuTriggerProps, open: boolean) => React.ReactNode
  onOpenChange: (open: boolean) => void
  /** Asks before deleting the whole table. */
  onDeleteTable: () => void
}

/** Checks and runs table commands on the editor. */
function commandsFor(editor: Editor) {
  const can = (command: Command) => command(editor.state)
  /**
   * `refocus` returns the cursor to the editor; toggles that keep the menu
   * open leave the focus in the menu instead.
   */
  const run = (command: Command, refocus = true) => {
    const applied = command(editor.state, editor.view.dispatch)
    if (refocus) editor.view.focus()
    return applied
  }
  return { can, run }
}

/** Checkbox state of a toggle item, shown as a tick and read out as text. */
function Toggle({ label, on }: { label: string; on: boolean }) {
  return (
    <span className="flex items-center justify-between gap-2">
      <span className="truncate">{label}</span>
      {on && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
      <span className="sr-only">{on ? ", açık" : ", kapalı"}</span>
    </span>
  )
}

/**
 * Steps the table through its width settings: automatic (wider than the
 * text only when the columns need it), full width, text column.
 */
function TableWidthItem({ editor, tablePos }: { editor: Editor; tablePos: number }) {
  const { run } = commandsFor(editor)
  const table = tableAt(editor.state.doc, tablePos)
  const layout = table ? tableLayout(table) : "auto"
  return (
    <MenuItem
      icon={MoveHorizontal}
      detail={TABLE_LAYOUT_LABEL[layout]}
      keepOpen
      disabled={!table}
      onSelect={() => run(setTableLayout(tablePos, nextTableLayout(layout)), false)}
    >
      Tablo Genişliği
    </MenuItem>
  )
}

export function RowMenu({ editor, target, trigger, onOpenChange, onDeleteTable }: HandleMenuProps) {
  const { can, run } = commandsFor(editor)
  const { tablePos, row, rowEnd } = target
  const table = tableAt(editor.state.doc, tablePos)
  const headerRow = table ? hasHeaderRow(table) : false
  // Deleting the last row deletes the table, after asking.
  const onlyRow = table ? TableMap.get(table).height <= 1 : true

  return (
    <Menu label="Satır" trigger={trigger} placement="bottom-start" onOpenChange={onOpenChange}>
      <MenuItem
        icon={ArrowUp}
        disabled={!table || (row === 0 && headerRow)}
        onSelect={() => run(insertRowAt(tablePos, row))}
      >
        Üste Satır Ekle
      </MenuItem>
      <MenuItem
        icon={ArrowDown}
        disabled={!table}
        onSelect={() => run(insertRowAt(tablePos, rowEnd))}
      >
        Alta Satır Ekle
      </MenuItem>
      <MenuItem
        icon={Copy}
        disabled={!can(duplicateRow(tablePos, row))}
        onSelect={() => run(duplicateRow(tablePos, row))}
      >
        Satırı Çoğalt
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        icon={ChevronUp}
        disabled={!can(moveRow(tablePos, row, row - 1))}
        onSelect={() => run(moveRow(tablePos, row, row - 1))}
      >
        Yukarı Taşı
      </MenuItem>
      <MenuItem
        icon={ChevronDown}
        disabled={!can(moveRow(tablePos, row, row + 1))}
        onSelect={() => run(moveRow(tablePos, row, row + 1))}
      >
        Aşağı Taşı
      </MenuItem>
      <MenuItem
        icon={PanelTop}
        keepOpen
        disabled={!table}
        onSelect={() => run(toggleHeaderRowAt(tablePos), false)}
      >
        <Toggle label="Başlık Satırı" on={headerRow} />
      </MenuItem>
      <MenuItem
        icon={Pin}
        keepOpen
        disabled={!table}
        onSelect={() => run(togglePin(tablePos, "pinRow"), false)}
      >
        <Toggle label="İlk Satırı Sabitle" on={table ? isPinned(table, "pinRow") : false} />
      </MenuItem>
      <TableWidthItem editor={editor} tablePos={tablePos} />
      <MenuSeparator />
      <MenuItem
        icon={Trash2}
        tone="danger"
        disabled={!table}
        onSelect={() => (onlyRow ? onDeleteTable() : run(deleteRowAt(tablePos, row)))}
      >
        Satırı Sil
      </MenuItem>
      <MenuItem icon={Grid2x2X} tone="danger" disabled={!table} onSelect={onDeleteTable}>
        Tabloyu Sil
      </MenuItem>
    </Menu>
  )
}

export function ColumnMenu({ editor, target, trigger, onOpenChange, onDeleteTable }: HandleMenuProps) {
  const { can, run } = commandsFor(editor)
  const { tablePos, col, colEnd } = target
  const table = tableAt(editor.state.doc, tablePos)
  const headerColumn = table ? hasHeaderColumn(table) : false
  const align = table ? columnAlign(table, col) : "left"
  // Deleting the last column deletes the table, after asking.
  const onlyColumn = table ? TableMap.get(table).width <= 1 : true

  return (
    <Menu label="Sütun" trigger={trigger} placement="bottom-start" onOpenChange={onOpenChange}>
      <MenuItem
        icon={ArrowLeft}
        disabled={!table || (col === 0 && headerColumn)}
        onSelect={() => run(insertColumnAt(tablePos, col))}
      >
        Sola Sütun Ekle
      </MenuItem>
      <MenuItem
        icon={ArrowRight}
        disabled={!table}
        onSelect={() => run(insertColumnAt(tablePos, colEnd))}
      >
        Sağa Sütun Ekle
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        icon={ALIGN_ICON[align]}
        detail={ALIGN_LABEL[align]}
        keepOpen
        disabled={!table}
        onSelect={() => run(setColumnAlign(tablePos, col, nextAlign(align)), false)}
      >
        Hizala
      </MenuItem>
      <MenuItem
        icon={PanelLeft}
        keepOpen
        disabled={!table}
        onSelect={() => run(toggleHeaderColumnAt(tablePos), false)}
      >
        <Toggle label="Başlık Sütunu" on={headerColumn} />
      </MenuItem>
      <MenuItem
        icon={Pin}
        keepOpen
        disabled={!table}
        onSelect={() => run(togglePin(tablePos, "pinColumn"), false)}
      >
        <Toggle label="İlk Sütunu Sabitle" on={table ? isPinned(table, "pinColumn") : false} />
      </MenuItem>
      <MenuItem
        icon={SquareSplitHorizontal}
        disabled={!can(equalizeColumns(tablePos))}
        onSelect={() => run(equalizeColumns(tablePos))}
      >
        Genişlikleri Eşitle
      </MenuItem>
      <TableWidthItem editor={editor} tablePos={tablePos} />
      <MenuSeparator />
      <MenuItem
        icon={Trash2}
        tone="danger"
        disabled={!table}
        onSelect={() => (onlyColumn ? onDeleteTable() : run(deleteColumnAt(tablePos, col)))}
      >
        Sütunu Sil
      </MenuItem>
      <MenuItem icon={Grid2x2X} tone="danger" disabled={!table} onSelect={onDeleteTable}>
        Tabloyu Sil
      </MenuItem>
    </Menu>
  )
}
