import { describe, it, expect } from "vitest"
import { getSchema } from "@tiptap/core"
import { getEditorExtensions } from "./index"
import { toCalloutTone } from "./callout"
import { applySubPageMeta, subPageIds } from "./block-export"
import { normalizeSubPageAttrs } from "./sub-page"
import { extractPlainText } from "@/lib/tiptap-text"

const schema = getSchema(getEditorExtensions())

const paragraph = (text?: string) =>
  text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" }

const callout = {
  type: "callout",
  attrs: { tone: "warning" },
  content: [paragraph("Yayından önce yedeğin alındığını kontrol et.")],
}

const toggle = {
  type: "details",
  attrs: { open: true },
  content: [
    {
      type: "detailsSummary",
      content: [{ type: "text", text: "Sunucuya nasıl bağlanılır?" }],
    },
    {
      type: "detailsContent",
      content: [paragraph("Önce VPN'i aç, sonra terminalden bağlan.")],
    },
  ],
}

const subPage = {
  type: "subPage",
  attrs: { pageId: "page-1", title: "Haftalık Plan", icon: null },
}

const check = (content: unknown[]) =>
  schema.nodeFromJSON({ type: "doc", content }).check()

describe("new blocks in the editor schema", () => {
  it("registers the node types", () => {
    for (const name of ["callout", "details", "detailsSummary", "detailsContent", "subPage"]) {
      expect(schema.nodes[name], name).toBeDefined()
    }
  })

  it("accepts a callout", () => {
    expect(() => check([callout])).not.toThrow()
  })

  it("accepts a toggle", () => {
    expect(() => check([toggle])).not.toThrow()
  })

  it("accepts a sub-page block", () => {
    expect(() => check([subPage])).not.toThrow()
  })

  it("accepts the blocks nested in each other and in columns", () => {
    const nested = {
      type: "callout",
      attrs: { tone: "info" },
      content: [toggle, subPage, paragraph()],
    }
    const columns = {
      type: "columns",
      attrs: { count: 2 },
      content: [
        { type: "column", content: [nested] },
        { type: "column", content: [callout] },
      ],
    }
    expect(() => check([nested, columns])).not.toThrow()
  })

  it("rejects a toggle without its summary", () => {
    const broken = { ...toggle, content: [toggle.content[1]] }
    expect(() => check([broken])).toThrow()
  })

  it("still loads a document without the new blocks", () => {
    expect(() =>
      check([
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Başlık" }] },
        paragraph("Eski bir sayfa."),
        { type: "pageLink", attrs: { pageId: "x", title: "Bağlantı", icon: null } },
      ])
    ).not.toThrow()
  })

  it("fills in defaults for missing attributes", () => {
    const node = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "callout", content: [paragraph()] },
        { ...toggle, attrs: undefined },
        { type: "subPage" },
      ],
    })
    expect(node.child(0).attrs.tone).toBe("info")
    // A toggle made without an open state starts open, so its content shows.
    expect(node.child(1).attrs.open).toBe(true)
    expect(node.child(2).attrs.pageId).toBeNull()
  })
})

describe("sub-page block from a crafted document", () => {
  const hostile: Record<string, unknown>[] = [
    { pageId: { id: "x" }, title: { text: "x" }, icon: ["img", { src: "x", onerror: "alert(1)" }] },
    { pageId: ["page-1"], title: ["script", "alert(1)"], icon: 42 },
    { pageId: 42, title: 42, icon: { a: 1 } },
    { pageId: "../../api/files/x", title: null, icon: true },
    { pageId: "javascript:alert(1)", title: "x".repeat(100_000), icon: "" },
  ]
  const toDOM = (attrs: Record<string, unknown>) => {
    const node = schema.nodeFromJSON({ type: "subPage", attrs })
    return node.type.spec.toDOM!(node) as readonly unknown[]
  }

  it("normalises every attribute to a safe value", () => {
    for (const attrs of hostile) {
      const clean = normalizeSubPageAttrs(attrs)
      const label = JSON.stringify(attrs).slice(0, 80)
      expect(clean.pageId, label).toBeNull()
      expect(typeof clean.title, label).toBe("string")
      expect(clean.icon, label).toBeNull()
    }
    expect(normalizeSubPageAttrs(subPage.attrs)).toEqual(subPage.attrs)
  })

  it("renders without throwing, without a link and without nested markup", () => {
    for (const attrs of hostile) {
      const label = JSON.stringify(attrs).slice(0, 80)
      let spec: readonly unknown[] = []
      expect(() => {
        spec = toDOM(attrs)
      }, label).not.toThrow()
      const text = JSON.stringify(spec)
      expect(text, label).not.toContain("href")
      expect(text, label).not.toContain("data-page-navigate")
      expect(text, label).not.toContain("onerror")
      expect(text, label).not.toContain("script")
      const [, outerAttrs] = spec
      const values = Object.values(outerAttrs as Record<string, unknown>)
      expect(values.every((value) => typeof value === "string"), label).toBe(true)
    }
  })

  it("still links a valid page", () => {
    const text = JSON.stringify(toDOM(subPage.attrs))
    expect(text).toContain('"href":"/documents/page-1"')
    expect(text).toContain("Haftalık Plan")
  })
})

describe("toCalloutTone", () => {
  it("keeps known tones and falls back to info", () => {
    expect(toCalloutTone("danger")).toBe("danger")
    expect(toCalloutTone("purple")).toBe("info")
    expect(toCalloutTone(undefined)).toBe("info")
  })
})

describe("sub-page titles in the export", () => {
  const doc = {
    type: "doc",
    content: [
      subPage,
      { type: "callout", attrs: { tone: "info" }, content: [{ ...subPage }, paragraph("x")] },
      { type: "subPage", attrs: { pageId: "page-2", title: "Eski", icon: null } },
    ],
  }

  it("collects each linked page once", () => {
    expect(subPageIds(doc)).toEqual(["page-1", "page-2"])
    expect(subPageIds(null)).toEqual([])
  })

  it("writes the current title and icon without changing the original", () => {
    type Json = { attrs?: Record<string, unknown>; content?: Json[] }
    const meta = new Map([["page-1", { title: "Yeni Ad", icon: "lucide:Calendar" }]])
    const result = applySubPageMeta(doc, meta) as Json
    const blocks = result.content ?? []

    expect(blocks[0].attrs).toEqual({
      pageId: "page-1",
      title: "Yeni Ad",
      icon: "lucide:Calendar",
    })
    expect(blocks[1].content?.[0].attrs?.title).toBe("Yeni Ad")
    // A page that could not be read keeps its stored title.
    expect(blocks[2].attrs?.title).toBe("Eski")
    expect((doc as Json).content?.[0].attrs?.title).toBe("Haftalık Plan")
  })
})

describe("search text of the new blocks", () => {
  it("puts a toggle's summary on its own line", () => {
    const text = extractPlainText({ type: "doc", content: [toggle, callout] })
    expect(text).toBe(
      "Sunucuya nasıl bağlanılır?\nÖnce VPN'i aç, sonra terminalden bağlan.\nYayından önce yedeğin alındığını kontrol et."
    )
  })
})
