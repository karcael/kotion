import type { Editor, Range } from "@tiptap/core"
import {
  AlignLeft,
  CheckSquare,
  Code,
  Columns3,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table,
} from "lucide-react"
import type { SlashItem } from "../slash-item"
import { createColumnsContent } from "../extensions/columns"

/** A second choice made inside the menu before the block is inserted. */
export type SlashStep = "columns"

export interface SlashMenuItem extends SlashItem {
  /** When set, choosing the entry opens this step instead of running it. */
  step?: SlashStep
}

export interface SlashItemCallbacks {
  /** Opens the image dialog; the range is where the image goes. */
  onImageRequest?: (range: Range) => void
  /** Opens the page link dialog; the range is where the link goes. */
  onPageLinkRequest?: (range: Range) => void
  /** Opens the table size picker at the cursor (the slash text is gone). */
  onTableRequest?: (editor: Editor) => void
}

export const COLUMN_COUNTS = [2, 3, 4] as const

/** Inserts a column layout and puts the cursor into its first column. */
export function insertColumns(editor: Editor, range: Range, count: number): void {
  editor.chain().focus().deleteRange(range).insertContent(createColumnsContent(count)).run()

  // insertContent leaves the cursor in the last column.
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "columns") {
      // columns > column > paragraph: three steps in from the layout's start.
      editor.commands.setTextSelection($from.before(depth) + 3)
      return
    }
  }
}

/**
 * Removes the typed slash text before a dialog opens, so cancelling the
 * dialog leaves nothing behind. The dialog inserts at the returned spot.
 */
function clearSlashText(editor: Editor, range: Range): Range {
  editor.chain().focus().deleteRange(range).run()
  return { from: range.from, to: range.from }
}

/** The blocks every page has, grouped as they appear in the menu. */
export function coreSlashItems(callbacks: SlashItemCallbacks): SlashMenuItem[] {
  const { onImageRequest, onPageLinkRequest, onTableRequest } = callbacks
  const media: SlashMenuItem[] = []
  if (onImageRequest) {
    media.push({
      title: "Görsel",
      description: "Dosya yükle veya URL ile ekle.",
      icon: ImageIcon,
      group: "Medya ve Bağlantılar",
      keywords: ["resim", "fotoğraf", "görüntü", "image"],
      run: (editor, range) => onImageRequest(clearSlashText(editor, range)),
    })
  }
  if (onPageLinkRequest) {
    media.push({
      title: "Sayfa Bağlantısı",
      description: "Başka bir sayfaya bağlantı ekle.",
      icon: FileText,
      group: "Medya ve Bağlantılar",
      keywords: ["sayfa", "bağlantı", "link"],
      run: (editor, range) => onPageLinkRequest(clearSlashText(editor, range)),
    })
  }

  return [

    {
      title: "Metin",
      description: "Normal metin paragrafı.",
      icon: AlignLeft,
      group: "Temel Bloklar",
      keywords: ["paragraf", "yazı", "düz metin"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).setParagraph().run(),
    },
    {
      title: "Başlık 1",
      description: "Büyük başlık.",
      icon: Heading1,
      group: "Temel Bloklar",
      keywords: ["başlık", "h1", "bölüm"],
      run: (editor, range) =>
        editor.chain().focus().deleteRange(range).setNode("heading", { level: 1 }).run(),
    },
    {
      title: "Başlık 2",
      description: "Orta başlık.",
      icon: Heading2,
      group: "Temel Bloklar",
      keywords: ["başlık", "h2", "alt başlık"],
      run: (editor, range) =>
        editor.chain().focus().deleteRange(range).setNode("heading", { level: 2 }).run(),
    },
    {
      title: "Başlık 3",
      description: "Küçük başlık.",
      icon: Heading3,
      group: "Temel Bloklar",
      keywords: ["başlık", "h3"],
      run: (editor, range) =>
        editor.chain().focus().deleteRange(range).setNode("heading", { level: 3 }).run(),
    },
    {
      title: "Alıntı",
      description: "Alıntı bloğu.",
      icon: Quote,
      group: "Temel Bloklar",
      keywords: ["söz", "alıntılama", "quote"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
    },
    {
      title: "Kod Bloğu",
      description: "Söz dizimi vurgulu kod.",
      icon: Code,
      group: "Temel Bloklar",
      keywords: ["kod", "program", "yazılım", "code"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
    },
    {
      title: "Ayırıcı",
      description: "Yatay ayırıcı çizgi.",
      icon: Minus,
      group: "Temel Bloklar",
      keywords: ["çizgi", "ayraç", "bölücü", "hr"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
    },
    {
      title: "Madde Listesi",
      description: "Madde işaretli liste.",
      icon: List,
      group: "Listeler",
      keywords: ["liste", "madde", "ul"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
    },
    {
      title: "Numaralı Liste",
      description: "Sıra numaralı maddeler.",
      icon: ListOrdered,
      group: "Listeler",
      keywords: ["liste", "sıralı", "numara", "ol"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
    },
    {
      title: "Yapılacaklar",
      description: "Onay kutulu görev listesi.",
      icon: CheckSquare,
      group: "Listeler",
      keywords: ["görev", "yapılacak", "onay kutusu", "todo", "liste"],
      run: (editor, range) => editor.chain().focus().deleteRange(range).toggleTaskList().run(),
    },
    ...media,
    {
      title: "Tablo",
      description: "Satır ve sütun sayısını seçerek ekle.",
      icon: Table,
      group: "Düzen",
      keywords: ["çizelge", "satır", "sütun"],
      run: (editor, range) => {
        if (onTableRequest) {
          // The slash text goes first: cancelling the picker leaves nothing.
          clearSlashText(editor, range)
          onTableRequest(editor)
          return
        }
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run()
      },
    },
    {
      title: "Sütunlar",
      description: "İçeriği sütunlara böl.",
      icon: Columns3,
      group: "Düzen",
      keywords: ["sütun", "kolon", "yan yana", "düzen"],
      step: "columns",
      run: (editor, range) => insertColumns(editor, range, 2),
    },
  ]
}

/** Splits a list into its groups, in the order the groups first appear. */
export function groupItems<T extends { group: string }>(items: readonly T[]): { group: string; items: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const list = groups.get(item.group)
    if (list) list.push(item)
    else groups.set(item.group, [item])
  }
  return Array.from(groups, ([group, list]) => ({ group, items: list }))
}
