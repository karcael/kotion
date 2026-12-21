import { describe, it, expect } from "vitest"
import { Editor, getSchema, type JSONContent } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import TaskList from "@tiptap/extension-task-list"
import TaskItem from "@tiptap/extension-task-item"
import { EditorState, TextSelection } from "@tiptap/pm/state"
import type { Node as PMNode } from "@tiptap/pm/model"
import { BLOCK_TYPES, currentBlockType } from "./block-types"

const schema = getSchema([StarterKit, TaskList, TaskItem])
const p = (text: string) => schema.node("paragraph", null, [schema.text(text)])

/** An editor stand-in with the cursor inside the first "x" of the document. */
function editorWith(...blocks: PMNode[]): Editor {
  const doc = schema.node("doc", null, blocks)
  let cursor = -1
  doc.descendants((node, pos) => {
    if (cursor === -1 && node.isText && node.text?.includes("x")) {
      cursor = pos + node.text.indexOf("x") + 1
    }
  })
  const state = EditorState.create({ schema, doc })
  return {
    state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, cursor))),
  } as unknown as Editor
}

describe("currentBlockType", () => {
  it("names text blocks", () => {
    expect(currentBlockType(editorWith(p("x")))).toBe("paragraph")
    expect(currentBlockType(editorWith(schema.node("heading", { level: 2 }, [schema.text("x")])))).toBe("heading2")
    expect(currentBlockType(editorWith(schema.node("codeBlock", null, [schema.text("x")])))).toBe("codeBlock")
  })

  it("names the list or quote around the text", () => {
    const item = (type: string) => schema.node(type, null, [p("x")])
    expect(currentBlockType(editorWith(schema.node("bulletList", null, [item("listItem")])))).toBe("bulletList")
    expect(currentBlockType(editorWith(schema.node("orderedList", null, [item("listItem")])))).toBe("orderedList")
    expect(currentBlockType(editorWith(schema.node("taskList", null, [item("taskItem")])))).toBe("taskList")
    expect(currentBlockType(editorWith(schema.node("blockquote", null, [p("x")])))).toBe("blockquote")
  })

  it("prefers a heading over the quote it sits in", () => {
    const heading = schema.node("heading", { level: 1 }, [schema.text("x")])
    expect(currentBlockType(editorWith(schema.node("blockquote", null, [heading])))).toBe("heading1")
  })
})

describe("BLOCK_TYPES", () => {
  it("lists every type once, with the names used in the slash menu", () => {
    expect(BLOCK_TYPES.map((t) => t.label)).toEqual([
      "Metin",
      "Başlık 1",
      "Başlık 2",
      "Başlık 3",
      "Madde Listesi",
      "Numaralı Liste",
      "Yapılacaklar",
      "Alıntı",
      "Kod Bloğu",
    ])
    expect(new Set(BLOCK_TYPES.map((t) => t.id)).size).toBe(BLOCK_TYPES.length)
  })
})

describe("BLOCK_TYPES apply", () => {
  const p2 = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })

  /** Headless editor with the cursor inside the first "x". */
  function run(content: object[], id: string) {
    const editor = new Editor({
      extensions: [StarterKit, TaskList, TaskItem],
      content: { type: "doc", content },
    })
    let cursor = -1
    editor.state.doc.descendants((node, pos) => {
      if (cursor === -1 && node.isText && node.text?.includes("x")) cursor = pos + 1
    })
    editor.commands.setTextSelection(cursor)
    const type = BLOCK_TYPES.find((t) => t.id === id)
    if (!type) throw new Error(`missing block type ${id}`)
    type.apply(editor)
    return { editor, json: (editor.getJSON() as JSONContent).content }
  }

  it("turns a paragraph into a heading", () => {
    expect(run([p2("x")], "heading1").json).toEqual([
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "x" }] },
    ])
  })

  it("takes a list item out of its list for Metin and for a heading", () => {
    const list = [{ type: "bulletList", content: [{ type: "listItem", content: [p2("x")] }] }]
    expect(run(list, "paragraph").json).toEqual([p2("x")])
    expect(run(list, "heading2").json).toEqual([
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "x" }] },
    ])
  })

  it("switches one kind of list to another in place", () => {
    const list = [{ type: "bulletList", content: [{ type: "listItem", content: [p2("x")] }] }]
    const { editor } = run(list, "orderedList")
    expect(currentBlockType(editor)).toBe("orderedList")
  })

  it("makes a list out of a quoted paragraph without keeping the quote", () => {
    const quote = [{ type: "blockquote", content: [p2("x")] }]
    const { editor, json } = run(quote, "bulletList")
    expect(currentBlockType(editor)).toBe("bulletList")
    expect(json?.[0].type).toBe("bulletList")
  })

  it("quotes a heading as a paragraph and code turns text into a code block", () => {
    const heading = [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "x" }] }]
    expect(run(heading, "blockquote").json).toEqual([{ type: "blockquote", content: [p2("x")] }])
    expect(run([p2("x")], "codeBlock").json?.[0].type).toBe("codeBlock")
  })
})
