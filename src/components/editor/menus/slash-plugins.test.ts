import { describe, it, expect } from "vitest"
import { getSchema, type Editor } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { EditorState, TextSelection } from "@tiptap/pm/state"
import { Minus, Table } from "lucide-react"
import { SLASH_KEY, createSlashPlugins, dismissTransaction } from "./slash-plugins"
import type { SlashMenuItem } from "./slash-items"

const schema = getSchema([StarterKit])

const ITEMS: SlashMenuItem[] = [
  { title: "Tablo", description: "Tablo ekle.", icon: Table, group: "Düzen", keywords: ["çizelge"], run: () => {} },
  { title: "Ayırıcı", description: "Yatay çizgi.", icon: Minus, group: "Temel", keywords: [], run: () => {} },
]

// The suggestion plugin reads only these two fields from the editor while it
// computes its state.
const editor = { isEditable: true, view: { composing: false } } as unknown as Editor

function createState(doc = schema.node("doc", null, [schema.node("paragraph")])) {
  const state = EditorState.create({
    schema,
    doc,
    plugins: createSlashPlugins({ editor, items: ITEMS, render: () => ({}) }),
  })
  return state.apply(state.tr.setSelection(TextSelection.atStart(state.doc)))
}

const type = (state: EditorState, text: string) => state.apply(state.tr.insertText(text))
const backspace = (state: EditorState, count = 1) => {
  const { from } = state.selection
  return state.apply(state.tr.delete(from - count, from))
}
const slash = (state: EditorState) =>
  SLASH_KEY.getState(state) as { active: boolean; query: string | null; range: { from: number } }

describe("slash menu plugins", () => {
  it("opens on a slash and follows the query", () => {
    let state = type(createState(), "/")
    expect(slash(state)).toMatchObject({ active: true, query: "" })
    state = type(state, "tab")
    expect(slash(state)).toMatchObject({ active: true, query: "tab" })
  })

  it("closes when nothing matches and opens again when it does", () => {
    let state = type(createState(), "/tabxyz")
    expect(slash(state).active).toBe(false)
    state = backspace(state, 3)
    expect(slash(state)).toMatchObject({ active: true, query: "tab" })
  })

  it("keeps a path such as /usr/local as plain text", () => {
    let state = type(createState(), "/usr")
    expect(slash(state).active).toBe(false)
    state = type(state, "/local")
    expect(slash(state).active).toBe(false)
    expect(state.doc.textContent).toBe("/usr/local")
  })

  it("stays closed after Escape until that slash is gone", () => {
    let state = type(createState(), "/ta")
    const from = slash(state).range.from
    state = state.apply(dismissTransaction(state, from))
    expect(slash(state).active).toBe(false)
    expect(state.doc.textContent).toBe("/ta")

    state = type(state, "b")
    expect(slash(state).active).toBe(false)

    state = backspace(state, 4)
    expect(state.doc.textContent).toBe("")
    state = type(state, "/")
    expect(slash(state).active).toBe(true)
  })

  it("needs a space or the line start before the slash", () => {
    const state = type(createState(), "a/ta")
    expect(slash(state).active).toBe(false)
    expect(slash(type(createState(), "a /ta")).active).toBe(true)
  })

  it("does not open inside a code block", () => {
    const doc = schema.node("doc", null, [schema.node("codeBlock")])
    const state = type(createState(doc), "/ta")
    expect(slash(state).active).toBe(false)
  })
})
