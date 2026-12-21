import type { Editor } from "@tiptap/core"
import {
  AlignLeft,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  type LucideIcon,
} from "lucide-react"

export type BlockTypeId =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote"
  | "codeBlock"

export interface BlockType {
  id: BlockTypeId
  label: string
  icon: LucideIcon
  /** Turns the blocks of the selection into this type. */
  apply: (editor: Editor) => void
}

const LIST_TOGGLES = {
  bulletList: (editor: Editor) => editor.chain().focus().toggleBulletList().run(),
  orderedList: (editor: Editor) => editor.chain().focus().toggleOrderedList().run(),
  taskList: (editor: Editor) => editor.chain().focus().toggleTaskList().run(),
}

/** Leaves any list or quote the selection is in, keeping the text. */
function unwrap(editor: Editor): void {
  const current = currentBlockType(editor)
  if (current === "bulletList" || current === "orderedList" || current === "taskList") {
    LIST_TOGGLES[current](editor)
  }
  if (editor.isActive("blockquote")) editor.chain().focus().lift("blockquote").run()
}

/** Makes a list; another kind of list is switched over in place. */
function makeList(kind: keyof typeof LIST_TOGGLES) {
  return (editor: Editor) => {
    if (editor.isActive("blockquote")) editor.chain().focus().lift("blockquote").run()
    LIST_TOGGLES[kind](editor)
  }
}

function setHeading(editor: Editor, level: 1 | 2 | 3): void {
  unwrap(editor)
  editor.chain().focus().setNode("heading", { level }).run()
}

/**
 * Block types offered by the format bar's type switcher. The same names are
 * used in the slash menu and the block handle's "Dönüştür" menu.
 */
export const BLOCK_TYPES: readonly BlockType[] = [
  {
    id: "paragraph",
    label: "Metin",
    icon: AlignLeft,
    apply: (editor) => {
      unwrap(editor)
      editor.chain().focus().setParagraph().run()
    },
  },
  { id: "heading1", label: "Başlık 1", icon: Heading1, apply: (e) => setHeading(e, 1) },
  { id: "heading2", label: "Başlık 2", icon: Heading2, apply: (e) => setHeading(e, 2) },
  { id: "heading3", label: "Başlık 3", icon: Heading3, apply: (e) => setHeading(e, 3) },
  { id: "bulletList", label: "Madde Listesi", icon: List, apply: makeList("bulletList") },
  { id: "orderedList", label: "Numaralı Liste", icon: ListOrdered, apply: makeList("orderedList") },
  { id: "taskList", label: "Yapılacaklar", icon: CheckSquare, apply: makeList("taskList") },
  {
    id: "blockquote",
    label: "Alıntı",
    icon: Quote,
    apply: (editor) => {
      unwrap(editor)
      editor.chain().focus().setParagraph().wrapIn("blockquote").run()
    },
  },
  {
    id: "codeBlock",
    label: "Kod Bloğu",
    icon: Code,
    apply: (editor) => {
      unwrap(editor)
      editor.chain().focus().setNode("codeBlock").run()
    },
  },
]

/**
 * Type of the block the selection starts in. A heading or code block wins;
 * otherwise the nearest list or quote around the text; otherwise "Metin".
 */
export function currentBlockType(editor: Editor): BlockTypeId {
  const { $from } = editor.state.selection
  const parent = $from.parent
  if (parent.type.name === "heading") {
    const level = Number(parent.attrs.level)
    return level === 1 ? "heading1" : level === 2 ? "heading2" : "heading3"
  }
  if (parent.type.name === "codeBlock") return "codeBlock"
  for (let depth = $from.depth - 1; depth > 0; depth--) {
    const name = $from.node(depth).type.name
    if (
      name === "bulletList" ||
      name === "orderedList" ||
      name === "taskList" ||
      name === "blockquote"
    ) {
      return name
    }
  }
  return "paragraph"
}
