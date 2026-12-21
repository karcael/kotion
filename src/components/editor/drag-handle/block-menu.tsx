"use client"

import type { Editor } from "@tiptap/react"
import type { Node as PMNode } from "@tiptap/pm/model"
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Code,
  Copy,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Trash2,
  type LucideIcon,
} from "lucide-react"
import { Menu, MenuItem, MenuLabel, MenuSeparator, type MenuTriggerProps } from "@/components/ui/menu"
import { convertTargets, type ConvertTarget } from "@/lib/block-convert"
import {
  blockIndex,
  convertBlockTo,
  deleteBlock,
  duplicateBlock,
  moveBlock,
  type BlockTarget,
} from "./block-actions"

/** Names shown at the top of the menu. Blocks not listed show "Blok". */
export const BLOCK_LABELS: Record<string, string> = {
  paragraph: "Metin",
  bulletList: "Madde Listesi",
  orderedList: "Numaralı Liste",
  taskList: "Yapılacaklar",
  codeBlock: "Kod Bloğu",
  blockquote: "Alıntı",
  table: "Tablo",
  columns: "Sütunlar",
  horizontalRule: "Ayırıcı",
  image: "Görsel",
  pageLink: "Sayfa Bağlantısı",
  callout: "Bilgi Kutusu",
  details: "Açılır Liste",
  subPage: "Alt Sayfa",
}

function blockLabel(node: PMNode): string {
  if (node.type.name === "heading") return `Başlık ${node.attrs.level ?? 1}`
  return BLOCK_LABELS[node.type.name] ?? "Blok"
}

const CONVERT_OPTIONS: Record<ConvertTarget, { label: string; icon: LucideIcon }> = {
  paragraph: { label: "Metin", icon: AlignLeft },
  heading1: { label: "Başlık 1", icon: Heading1 },
  heading2: { label: "Başlık 2", icon: Heading2 },
  heading3: { label: "Başlık 3", icon: Heading3 },
  bulletList: { label: "Madde Listesi", icon: List },
  orderedList: { label: "Numaralı Liste", icon: ListOrdered },
  taskList: { label: "Yapılacaklar", icon: CheckSquare },
  codeBlock: { label: "Kod Bloğu", icon: Code },
  blockquote: { label: "Alıntı", icon: Quote },
}

interface BlockMenuProps {
  editor: Editor
  /** The block the menu acts on, read when an item is chosen. */
  getTarget: () => BlockTarget | null
  onOpenChange: (open: boolean) => void
  trigger: (props: MenuTriggerProps, open: boolean) => React.ReactNode
}

/** The menu of the block handle. Every action goes to the handle's block. */
export function BlockMenu({ editor, getTarget, onOpenChange, trigger }: BlockMenuProps) {
  return (
    <Menu
      label="Blok Menüsü"
      // Beside the handle, so the menu does not cover the block.
      placement="left-start"
      onOpenChange={onOpenChange}
      trigger={trigger}
    >
      <BlockMenuItems editor={editor} getTarget={getTarget} />
    </Menu>
  )
}

function BlockMenuItems({ editor, getTarget }: Pick<BlockMenuProps, "editor" | "getTarget">) {
  const target = getTarget()
  if (!target) return null

  const { doc } = editor.state
  const index = blockIndex(doc, target.pos)
  const targets = convertTargets(target.node)

  /** Runs an action on the block as it is when the item is chosen. */
  const act = (action: (t: BlockTarget) => void) => () => {
    const current = getTarget()
    if (current) action(current)
  }

  return (
    <>
      <MenuLabel>{blockLabel(target.node)}</MenuLabel>
      <MenuItem icon={Copy} onSelect={act((t) => duplicateBlock(editor, t))}>
        Çoğalt
      </MenuItem>
      <MenuItem
        icon={ArrowUp}
        disabled={index === 0}
        onSelect={act((t) => moveBlock(editor, t, -1))}
      >
        Yukarı Taşı
      </MenuItem>
      <MenuItem
        icon={ArrowDown}
        disabled={index >= doc.childCount - 1}
        onSelect={act((t) => moveBlock(editor, t, 1))}
      >
        Aşağı Taşı
      </MenuItem>

      {targets.length > 0 && (
        <>
          <MenuSeparator />
          <MenuLabel>Dönüştür</MenuLabel>
          {targets.map((to) => (
            <MenuItem
              key={to}
              icon={CONVERT_OPTIONS[to].icon}
              iconClassName="text-muted-foreground"
              onSelect={act((t) => convertBlockTo(editor, t, to))}
            >
              {CONVERT_OPTIONS[to].label}
            </MenuItem>
          ))}
        </>
      )}

      <MenuSeparator />
      <MenuItem icon={Trash2} tone="danger" onSelect={act((t) => deleteBlock(editor, t))}>
        Sil
      </MenuItem>
    </>
  )
}
