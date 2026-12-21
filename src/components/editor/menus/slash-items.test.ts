import { describe, it, expect, vi } from "vitest"
import { Editor, type JSONContent, type Range } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { TableKit } from "@tiptap/extension-table"
import { Columns, Column } from "../extensions/columns"
import { coreSlashItems, groupItems, insertColumns } from "./slash-items"

/** A headless editor whose only paragraph holds `text`, cursor at its end. */
function editorWith(text: string) {
  const content: JSONContent = {
    type: "doc",
    content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }],
  }
  const editor = new Editor({ extensions: [StarterKit, TableKit, Columns, Column], content })
  editor.commands.setTextSelection(1 + text.length)
  return editor
}

/** The range of the typed slash command at the end of the paragraph. */
const slashRange = (editor: Editor, typed: string): Range => {
  const to = editor.state.selection.from
  return { from: to - typed.length, to }
}

const find = (items: ReturnType<typeof coreSlashItems>, title: string) => {
  const item = items.find((i) => i.title === title)
  if (!item) throw new Error(`missing slash item ${title}`)
  return item
}

describe("slash items", () => {
  it("removes the slash text when a block is inserted", () => {
    const editor = editorWith("/başlık")
    find(coreSlashItems({}), "Başlık 2").run(editor, slashRange(editor, "/başlık"))
    expect((editor.getJSON() as JSONContent).content?.[0]).toEqual({
      type: "heading",
      attrs: { level: 2 },
    })
  })

  it("removes the slash text before the image dialog opens", () => {
    const editor = editorWith("Not /gör")
    const onImageRequest = vi.fn()
    const range = slashRange(editor, "/gör")
    find(coreSlashItems({ onImageRequest }), "Görsel").run(editor, range)
    expect(editor.state.doc.textContent).toBe("Not ")
    // Cancelling the dialog now leaves nothing; choosing inserts right here.
    expect(onImageRequest).toHaveBeenCalledWith({ from: range.from, to: range.from })
  })

  it("removes the slash text before the page link dialog opens", () => {
    const editor = editorWith("/sayfa")
    const onPageLinkRequest = vi.fn()
    find(coreSlashItems({ onPageLinkRequest }), "Sayfa Bağlantısı").run(
      editor,
      slashRange(editor, "/sayfa")
    )
    expect(editor.state.doc.textContent).toBe("")
    expect(onPageLinkRequest).toHaveBeenCalledOnce()
  })

  it("leaves out dialog entries when the editor offers no dialog", () => {
    const titles = coreSlashItems({}).map((i) => i.title)
    expect(titles).not.toContain("Görsel")
    expect(titles).not.toContain("Sayfa Bağlantısı")
  })

  it("opens the table size picker after removing the slash text", () => {
    const editor = editorWith("/tablo")
    const onTableRequest = vi.fn((e: Editor) => {
      expect(e.state.doc.textContent).toBe("")
    })
    find(coreSlashItems({ onTableRequest }), "Tablo").run(editor, slashRange(editor, "/tablo"))
    expect(onTableRequest).toHaveBeenCalledWith(editor)
  })

  it("inserts a 3 by 3 table when no picker is offered", () => {
    const editor = editorWith("/tablo")
    find(coreSlashItems({}), "Tablo").run(editor, slashRange(editor, "/tablo"))
    const table = (editor.getJSON() as JSONContent).content?.find((n) => n.type === "table")
    expect(table?.content).toHaveLength(3)
    expect(table?.content?.[0].content).toHaveLength(3)
  })

  it("puts the cursor into the first column of a new layout", () => {
    const editor = editorWith("/sütun")
    insertColumns(editor, slashRange(editor, "/sütun"), 3)
    const { $from } = editor.state.selection
    expect($from.parent.type.name).toBe("paragraph")
    expect($from.node($from.depth - 1).type.name).toBe("column")
    expect($from.index($from.depth - 2)).toBe(0)
    expect($from.node($from.depth - 2).childCount).toBe(3)
  })

  it("groups entries in the order their groups first appear", () => {
    const groups = groupItems([
      { group: "A", n: 1 },
      { group: "B", n: 2 },
      { group: "A", n: 3 },
    ])
    expect(groups).toEqual([
      { group: "A", items: [{ group: "A", n: 1 }, { group: "A", n: 3 }] },
      { group: "B", items: [{ group: "B", n: 2 }] },
    ])
  })
})
