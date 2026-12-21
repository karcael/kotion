import { describe, it, expect } from "vitest"
import { Editor, type JSONContent } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { TextStyle } from "@tiptap/extension-text-style"
import Link from "@tiptap/extension-link"
import { PaletteColor, PaletteHighlight } from "./color-marks"
import { normalizeLinkUrl } from "./link-url"

function editorWith(text: string) {
  return new Editor({
    extensions: [StarterKit.configure({ link: false }), TextStyle, PaletteColor, PaletteHighlight, Link],
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
  })
}

const marksOf = (editor: Editor) =>
  (editor.getJSON() as JSONContent).content?.[0].content?.map((n) => ({
    text: n.text,
    marks: n.marks ?? [],
  }))

describe("colour marks", () => {
  it("stores the palette key and clears it with Varsayılan", () => {
    const editor = editorWith("renkli yazı")
    editor.chain().setTextSelection({ from: 1, to: 7 }).setColor("blue").run()
    expect(marksOf(editor)?.[0]).toEqual({
      text: "renkli",
      marks: [{ type: "textStyle", attrs: { color: "blue" } }],
    })
    expect(editor.getAttributes("textStyle").color).toBe("blue")

    editor.chain().setTextSelection({ from: 1, to: 7 }).unsetColor().run()
    expect(marksOf(editor)).toEqual([{ text: "renkli yazı", marks: [] }])
  })

  it("stores the highlight key and clears it with Yok", () => {
    const editor = editorWith("vurgulu")
    editor.chain().setTextSelection({ from: 1, to: 8 }).setHighlight({ color: "pink" }).run()
    expect(marksOf(editor)?.[0].marks).toEqual([{ type: "highlight", attrs: { color: "pink" } }])
    editor.chain().setTextSelection({ from: 1, to: 8 }).unsetHighlight().run()
    expect(marksOf(editor)?.[0].marks).toEqual([])
  })
})

describe("links from the link field", () => {
  it("applies the normalised address and edits the whole link later", () => {
    const editor = editorWith("site adresi")
    const first = normalizeLinkUrl("ornek.com")
    if (!first.ok) throw new Error("expected a valid address")
    editor.chain().setTextSelection({ from: 1, to: 5 }).extendMarkRange("link").setLink({ href: first.href }).run()
    expect(editor.getAttributes("link").href).toBe("https://ornek.com")

    // Editing from a selection inside the link updates all of it.
    editor.chain().setTextSelection({ from: 2, to: 3 }).extendMarkRange("link").setLink({ href: "https://yeni.com" }).run()
    const linked = marksOf(editor)?.find((n) => n.marks.some((m) => m.type === "link"))
    expect(linked?.text).toBe("site")
    expect(linked?.marks[0].attrs?.href).toBe("https://yeni.com")

    editor.chain().setTextSelection({ from: 2, to: 3 }).extendMarkRange("link").unsetLink().run()
    expect(marksOf(editor)).toEqual([{ text: "site adresi", marks: [] }])
  })
})
