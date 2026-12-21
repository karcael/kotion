import type { Editor, Range } from "@tiptap/core"
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state"
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion"
import { searchSlashItems, type SlashHit } from "./slash-search"
import { insertColumns, type SlashMenuItem } from "./slash-items"

/** What the menu asks the editor to insert. */
export type SlashChoice =
  | { kind: "item"; item: SlashMenuItem }
  | { kind: "columns"; count: number }

export const SLASH_KEY = new PluginKey("slashCommand")

// Position of the slash whose menu was closed with Escape. Typing on after it
// does not open the menu again until that slash is deleted.
const DISMISSED_KEY = new PluginKey<number | null>("slashCommandDismissed")

function dismissedSlashPlugin(): Plugin<number | null> {
  return new Plugin<number | null>({
    key: DISMISSED_KEY,
    state: {
      init: () => null,
      apply(tr, value) {
        const meta: unknown = tr.getMeta(DISMISSED_KEY)
        if (typeof meta === "number") return meta
        if (value === null || !tr.docChanged) return value
        const mapped = tr.mapping.mapResult(value)
        if (mapped.deletedAfter) return null
        const pos = mapped.pos
        if (pos + 1 > tr.doc.content.size) return null
        return tr.doc.textBetween(pos, pos + 1) === "/" ? pos : null
      },
    },
  })
}

/** Closes the menu and keeps the typed text; see DISMISSED_KEY. */
export function dismissTransaction(state: EditorState, slashPos: number): Transaction {
  return state.tr.setMeta(DISMISSED_KEY, slashPos).setMeta(SLASH_KEY, { exit: true })
}

function isInCode(state: EditorState, pos: number): boolean {
  return Boolean(state.doc.resolve(pos).parent.type.spec.code)
}

export function runSlashChoice(editor: Editor, range: Range, choice: SlashChoice): void {
  if (choice.kind === "columns") insertColumns(editor, range, choice.count)
  else choice.item.run(editor, range)
}

type SlashRender = SuggestionOptions<SlashHit<SlashMenuItem>, SlashChoice>["render"]

/**
 * The plugins behind the slash menu. The menu opens on a slash at the start
 * of a line or after a space, outside code. While the text after the slash
 * matches nothing it stays closed, so every key (Enter included) reaches the
 * editor and text such as "/usr/local" can be typed freely.
 */
export function createSlashPlugins({
  editor,
  items,
  render,
}: {
  editor: Editor
  items: SlashMenuItem[]
  render: SlashRender
}): Plugin[] {
  const search = (query: string) => searchSlashItems(items, query)

  return [
    // Listed before the suggestion plugin: its state is read while the
    // suggestion state of the same transaction is computed.
    dismissedSlashPlugin(),
    Suggestion<SlashHit<SlashMenuItem>, SlashChoice>({
      editor,
      pluginKey: SLASH_KEY,
      char: "/",
      allow: ({ state, range }) =>
        !isInCode(state, range.from) && DISMISSED_KEY.getState(state) !== range.from,
      shouldShow: ({ query }) => search(query).length > 0,
      items: ({ query }) => search(query),
      command: ({ editor, range, props }) => runSlashChoice(editor, range, props),
      render,
    }),
  ]
}
