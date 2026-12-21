import { describe, it, expect } from "vitest"
import { getOutline } from "./outline"

const heading = (level: number, text: string) => ({
  type: "heading",
  attrs: { level },
  content: text ? [{ type: "text", text }] : undefined,
})

const paragraph = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
})

describe("getOutline", () => {
  it("returns an empty list for missing or malformed input", () => {
    expect(getOutline(null)).toEqual([])
    expect(getOutline(undefined)).toEqual([])
    expect(getOutline("text")).toEqual([])
    expect(getOutline({ type: "doc" })).toEqual([])
    expect(getOutline({ type: "doc", content: "nope" })).toEqual([])
  })

  it("lists headings in document order with their level", () => {
    const doc = {
      type: "doc",
      content: [
        heading(1, "Amaç"),
        paragraph("Giriş metni."),
        heading(2, "Kapsam"),
        heading(3, "Kapsam Dışı"),
        heading(1, "Takvim"),
      ],
    }
    expect(getOutline(doc)).toEqual([
      { index: 0, level: 1, text: "Amaç" },
      { index: 1, level: 2, text: "Kapsam" },
      { index: 2, level: 3, text: "Kapsam Dışı" },
      { index: 3, level: 1, text: "Takvim" },
    ])
  })

  it("joins marked text and line breaks into one line", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [
            { type: "text", text: "Faz 5: " },
            { type: "text", text: "Editör", marks: [{ type: "bold" }] },
            { type: "hardBreak" },
            { type: "text", text: "  ve   Tablolar " },
          ],
        },
      ],
    }
    expect(getOutline(doc)).toEqual([
      { index: 0, level: 2, text: "Faz 5: Editör ve Tablolar" },
    ])
  })

  it("skips empty headings but keeps counting them", () => {
    const doc = {
      type: "doc",
      content: [heading(1, ""), heading(2, "   "), heading(2, "Dolu")],
    }
    expect(getOutline(doc)).toEqual([{ index: 2, level: 2, text: "Dolu" }])
  })

  it("shows deeper levels as level 3 and treats a missing level as 1", () => {
    const doc = {
      type: "doc",
      content: [
        heading(4, "Dördüncü"),
        heading(6, "Altıncı"),
        { type: "heading", content: [{ type: "text", text: "Düzeysiz" }] },
      ],
    }
    expect(getOutline(doc)).toEqual([
      { index: 0, level: 3, text: "Dördüncü" },
      { index: 1, level: 3, text: "Altıncı" },
      { index: 2, level: 1, text: "Düzeysiz" },
    ])
  })

  it("finds headings nested in blocks", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "columns",
          content: [
            { type: "column", content: [heading(2, "Sol")] },
            { type: "column", content: [heading(2, "Sağ")] },
          ],
        },
        {
          type: "callout",
          attrs: { tone: "info" },
          content: [heading(3, "Kutudaki")],
        },
      ],
    }
    expect(getOutline(doc).map((item) => item.text)).toEqual([
      "Sol",
      "Sağ",
      "Kutudaki",
    ])
  })

  it("leaves out headings hidden in a closed toggle but counts them", () => {
    const toggle = (open: boolean, text: string) => ({
      type: "details",
      attrs: { open },
      content: [
        { type: "detailsSummary", content: [{ type: "text", text: "Özet" }] },
        { type: "detailsContent", content: [heading(2, text)] },
      ],
    })
    const doc = {
      type: "doc",
      content: [toggle(false, "Gizli"), toggle(true, "Açık"), heading(1, "Son")],
    }
    expect(getOutline(doc)).toEqual([
      { index: 1, level: 2, text: "Açık" },
      { index: 2, level: 1, text: "Son" },
    ])
  })
})
