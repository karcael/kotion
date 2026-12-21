import type { Editor } from "@tiptap/core"
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight"
import { TextSelection } from "@tiptap/pm/state"
import { ReactNodeViewRenderer } from "@tiptap/react"
import { lowlight } from "@/lib/code-highlight"
import { indentCode, outdentCode } from "@/lib/code-indent"
import { CodeBlockComponent } from "../code-block-component"

/**
 * Tab and Shift+Tab inside a code block. Returns true whenever the selection
 * is inside one block, so the key never moves the focus out of the editor.
 */
function indentInCodeBlock(editor: Editor, direction: "indent" | "outdent"): boolean {
  if (!editor.isEditable) return false
  const { state, view } = editor
  const { selection } = state
  const { $from, $to } = selection
  if ($from.parent.type.name !== "codeBlock" || !$from.sameParent($to)) return false

  // A code block holds plain text only, so text offsets equal positions.
  const start = $from.start()
  const text = $from.parent.textContent
  const run = direction === "indent" ? indentCode : outdentCode
  const result = run(text, selection.from - start, selection.to - start)
  if (result.edits.length === 0) return true

  const tr = state.tr
  for (let i = result.edits.length - 1; i >= 0; i--) {
    const edit = result.edits[i]
    if (edit.insert) tr.insertText(edit.insert, start + edit.from, start + edit.to)
    else tr.delete(start + edit.from, start + edit.to)
  }
  const from = start + result.selection.from
  const to = start + result.selection.to
  const backwards = selection.anchor > selection.head
  tr.setSelection(TextSelection.create(tr.doc, backwards ? to : from, backwards ? from : to))
  view.dispatch(tr.scrollIntoView())
  return true
}

export const CodeBlock = CodeBlockLowlight.extend({
  // Ahead of the list and table keymaps, so Tab indents code even inside a
  // list item or a table cell.
  priority: 110,

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockComponent)
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Tab: ({ editor }) => indentInCodeBlock(editor, "indent"),
      "Shift-Tab": ({ editor }) => indentInCodeBlock(editor, "outdent"),
    }
  },
}).configure({ lowlight, enableTabIndentation: false })
