import type { Editor } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Selection, type Transaction } from "@tiptap/pm/state"
import { convertBlock, type ConvertTarget } from "@/lib/block-convert"

/** A top-level block: the position before it and the node itself. */
export interface BlockTarget {
  pos: number
  node: PMNode
}

/**
 * The block as it is in the current document, or null when the position no
 * longer starts a top-level block. Every action checks this first, so it
 * changes exactly the block the handle was shown for and nothing else.
 */
function resolveTarget(editor: Editor, target: BlockTarget): BlockTarget | null {
  if (!editor.isEditable) return null
  const { doc } = editor.state
  if (target.pos < 0 || target.pos >= doc.content.size) return null
  if (doc.resolve(target.pos).depth !== 0) return null
  const node = doc.nodeAt(target.pos)
  return node ? { pos: target.pos, node } : null
}

function dispatch(editor: Editor, tr: Transaction) {
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
}

/** Index of the block among the top-level blocks. */
export function blockIndex(doc: PMNode, pos: number): number {
  return doc.resolve(pos).index(0)
}

export function deleteBlock(editor: Editor, target: BlockTarget) {
  const t = resolveTarget(editor, target)
  if (!t) return
  const { state } = editor
  const end = t.pos + t.node.nodeSize
  // The page always keeps one block.
  const tr =
    state.doc.childCount === 1
      ? state.tr.replaceWith(t.pos, end, state.schema.nodes.paragraph.create())
      : state.tr.delete(t.pos, end)
  dispatch(editor, tr)
}

/** Puts a copy of the block right below it ("Çoğalt"). */
export function duplicateBlock(editor: Editor, target: BlockTarget) {
  const t = resolveTarget(editor, target)
  if (!t) return
  const end = t.pos + t.node.nodeSize
  const tr = editor.state.tr.insert(end, t.node)
  tr.setSelection(Selection.near(tr.doc.resolve(end + 1)))
  dispatch(editor, tr)
}

/** Moves the block so that it becomes block number `index` (0-based, counted before the move). */
export function moveBlockTo(editor: Editor, target: BlockTarget, index: number) {
  const t = resolveTarget(editor, target)
  if (!t) return
  const { doc } = editor.state
  const from = blockIndex(doc, t.pos)
  const to = Math.max(0, Math.min(index, doc.childCount))
  if (to === from || to === from + 1) return

  let targetPos = 0
  for (let i = 0; i < to; i++) targetPos += doc.child(i).nodeSize

  const tr = editor.state.tr.delete(t.pos, t.pos + t.node.nodeSize)
  const insertAt = tr.mapping.map(targetPos)
  tr.insert(insertAt, t.node)
  tr.setSelection(Selection.near(tr.doc.resolve(insertAt + 1)))
  dispatch(editor, tr)
}

export function moveBlock(editor: Editor, target: BlockTarget, direction: -1 | 1) {
  const t = resolveTarget(editor, target)
  if (!t) return
  const index = blockIndex(editor.state.doc, t.pos)
  // moveBlockTo counts positions before the move: one down is index + 2.
  moveBlockTo(editor, t, direction < 0 ? index - 1 : index + 2)
}

export function convertBlockTo(editor: Editor, target: BlockTarget, to: ConvertTarget) {
  const t = resolveTarget(editor, target)
  if (!t) return
  const replacement = convertBlock(t.node, to, editor.state.schema)
  if (!replacement) return
  const tr = editor.state.tr.replaceWith(t.pos, t.pos + t.node.nodeSize, replacement)
  // Cursor at the end of the converted text.
  tr.setSelection(Selection.near(tr.doc.resolve(t.pos + replacement.nodeSize), -1))
  dispatch(editor, tr)
}
