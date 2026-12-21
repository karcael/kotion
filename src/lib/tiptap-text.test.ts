import { describe, it, expect } from "vitest"
import { extractPlainText } from "./tiptap-text"

describe("extractPlainText", () => {
  it("returns empty string for null/empty", () => {
    expect(extractPlainText(null)).toBe("")
    expect(extractPlainText({ type: "doc", content: [] })).toBe("")
  })

  it("extracts text from a paragraph", () => {
    const doc = { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Merhaba dünya" }] },
    ]}
    expect(extractPlainText(doc)).toBe("Merhaba dünya")
  })

  it("separates block nodes with newlines", () => {
    const doc = { type: "doc", content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Başlık" }] },
      { type: "paragraph", content: [{ type: "text", text: "Gövde" }] },
    ]}
    expect(extractPlainText(doc)).toBe("Başlık\nGövde")
  })

  it("extracts text from nested tables and lists", () => {
    const doc = { type: "doc", content: [
      { type: "bulletList", content: [
        { type: "listItem", content: [
          { type: "paragraph", content: [{ type: "text", text: "Madde" }] },
        ]},
      ]},
    ]}
    expect(extractPlainText(doc)).toContain("Madde")
  })

  it("collapses excessive blank lines", () => {
    const doc = { type: "doc", content: [
      { type: "paragraph" },
      { type: "paragraph" },
      { type: "paragraph", content: [{ type: "text", text: "x" }] },
    ]}
    expect(extractPlainText(doc)).toBe("x")
  })

  it("includes mentions, attachment names and link card titles", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Toplantı " },
            { type: "dateMention", attrs: { date: "2026-12-21" } },
            { type: "text", text: " günü, " },
            { type: "personMention", attrs: { userId: "u1", name: "Ayşe Yılmaz" } },
          ],
        },
        { type: "attachment", attrs: { attachmentId: "a1", name: "Bütçe.pdf" } },
        { type: "linkCard", attrs: { url: "https://ornek.com", title: "Örnek Site" } },
      ],
    }
    expect(extractPlainText(doc)).toBe(
      "Toplantı 21 Aralık 2026 günü, @Ayşe Yılmaz\nBütçe.pdf\nÖrnek Site"
    )
  })

  it("leaves the stored titles of page mentions out of the search text", () => {
    // The stored title may belong to a page the reader cannot open, and the
    // search snippet would show it to anyone who can read this page.
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Bkz. " },
            { type: "pageMention", attrs: { pageId: "p1", title: "Gizli Proje" } },
            { type: "text", text: " sayfası." },
          ],
        },
      ],
    }
    expect(extractPlainText(doc)).toBe("Bkz. sayfası.")
  })

  it("does not throw on node types named like Object properties", () => {
    // JSON.parse keeps "__proto__" as an own key, as a stored document would.
    const doc = JSON.parse(`{
      "type": "doc",
      "content": [
        { "type": "constructor", "attrs": { "name": "a" }, "content": [{ "type": "text", "text": "Bir" }] },
        { "type": "__proto__", "content": [{ "type": "text", "text": "İki" }] },
        { "type": "toString", "text": "Üç" },
        { "type": "hasOwnProperty" },
        { "type": 5 },
        null,
        "metin",
        { "type": "paragraph", "content": [{ "type": "text", "text": "Dört" }] }
      ]
    }`)
    expect(() => extractPlainText(doc)).not.toThrow()
    expect(extractPlainText(doc)).toBe("BirİkiÜçDört")
  })
})
