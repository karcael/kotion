import { describe, expect, it } from "vitest"
import { getSchema } from "@tiptap/core"
import Link from "@tiptap/extension-link"
import StarterKit from "@tiptap/starter-kit"
import type { DOMOutputSpec, Node as PMNode, TagParseRule } from "@tiptap/pm/model"
import { Attachment, normalizeAttachmentAttrs } from "./attachment"

const schema = getSchema([StarterKit.configure({ link: false }), Link, Attachment])

const attachment = (attrs: Record<string, unknown>) =>
  schema.nodeFromJSON({ type: "doc", content: [{ type: "attachment", attrs }] }).firstChild!

const toDOM = (node: PMNode) => node.type.spec.toDOM?.(node) as readonly unknown[]

const rule = () => schema.nodes.attachment.spec.parseDOM![0] as TagParseRule

/** Minimal stand-in for the element a parse rule receives. */
const element = (attrs: Record<string, string>, nameText?: string) =>
  ({
    getAttribute: (name: string) => attrs[name] ?? null,
    querySelector: (selector: string) =>
      selector === ".attachment-name" && nameText !== undefined ? { textContent: nameText } : null,
  }) as unknown as HTMLElement

const stored = {
  attachmentId: "cmxw988ji0001yp5zla5j8fah",
  name: "Bütçe 2027.xlsx",
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  size: 2516582,
}

describe("attachment node", () => {
  it("is an atom block that stores id, name, type and size", () => {
    const node = attachment(stored)
    expect(node.type.isBlock).toBe(true)
    expect(node.type.isAtom).toBe(true)
    expect(node.attrs).toEqual(stored)
    expect(() => node.check()).not.toThrow()
  })

  it("renders a link to the download with its data", () => {
    const [tag, attrs, ...children] = toDOM(attachment(stored))
    expect(tag).toBe("a")
    expect(attrs).toEqual({
      "data-type": "attachment",
      class: "attachment",
      href: "/api/attachments/cmxw988ji0001yp5zla5j8fah",
      "data-attachment-id": "cmxw988ji0001yp5zla5j8fah",
      "data-name": "Bütçe 2027.xlsx",
      "data-mime-type": stored.mimeType,
      "data-size": "2516582",
    })
    const texts = children.map((child) => (child as DOMOutputSpec[])[2])
    expect(texts.slice(1)).toEqual(["Bütçe 2027.xlsx", "Excel Tablosu · 2,4 MB"])
  })

  it("renders no address for an id that is not safe", () => {
    const [, attrs] = toDOM(attachment({ ...stored, attachmentId: "javascript:alert(1)" }))
    expect(attrs).not.toHaveProperty("href")
    expect(attrs).not.toHaveProperty("data-attachment-id")
  })

  it("is parsed before the link mark could take the element", () => {
    expect(rule().tag).toBe('a[data-type="attachment"]')
    expect(rule().priority).toBeGreaterThan(50)
  })

  it("reads its attributes back from the rendered element", () => {
    const attrs = rule().getAttrs!(
      element({
        "data-attachment-id": stored.attachmentId,
        "data-name": stored.name,
        "data-mime-type": stored.mimeType,
        "data-size": "2516582",
      })
    )
    expect(attrs).toEqual(stored)
  })

  it("cleans foreign values when pasted", () => {
    const attrs = rule().getAttrs!(
      element(
        {
          "data-attachment-id": "../documents/x",
          "data-mime-type": "text/html",
          "data-size": "-1",
        },
        "../gizli\u202Eexe.pdf"
      )
    )
    // Missing values are left out, so the defaults apply.
    expect(schema.nodes.attachment.create(attrs || {}).attrs).toEqual({
      attachmentId: null,
      name: "gizliexe.pdf",
      mimeType: "application/octet-stream",
      size: null,
    })
  })
})

describe("attachment attributes from a crafted document", () => {
  // Stored documents are written by any editor of the page and are not
  // checked by the server, so any JSON value can arrive in any attribute.
  const hostile: Record<string, unknown>[] = [
    { attachmentId: { id: "a" }, name: { text: "x" }, mimeType: ["application/pdf"], size: "12" },
    {
      attachmentId: ["cmxw988ji0001yp5zla5j8fah"],
      // An array is a DOM spec to ProseMirror: it must never reach renderHTML.
      name: ["img", { src: "x", onerror: "alert(1)" }],
      mimeType: 5,
      size: -1,
    },
    { attachmentId: 42, name: 42, mimeType: null, size: Number.POSITIVE_INFINITY },
    { attachmentId: true, name: false, mimeType: {}, size: Number.NaN },
    {
      attachmentId: "a".repeat(65),
      name: "ç".repeat(100_000),
      mimeType: "x".repeat(10_000),
      size: [1],
    },
    { attachmentId: "../etc/passwd", name: "", mimeType: "text/html", size: { n: 1 } },
  ]

  it("normalises every attribute to a safe value", () => {
    for (const attrs of hostile) {
      const clean = normalizeAttachmentAttrs(attrs)
      const label = JSON.stringify(attrs).slice(0, 80)
      expect(clean.attachmentId, label).toBeNull()
      expect(typeof clean.name, label).toBe("string")
      expect(clean.name.length, label).toBeGreaterThan(0)
      expect(Array.from(clean.name).length, label).toBeLessThanOrEqual(200)
      expect(clean.mimeType, label).toBe("application/octet-stream")
      expect(clean.size, label).toBeNull()
    }
  })

  it("keeps valid stored values as they are", () => {
    expect(normalizeAttachmentAttrs(stored)).toEqual(stored)
    expect(normalizeAttachmentAttrs({ ...stored, size: 0 }).size).toBe(0)
    expect(normalizeAttachmentAttrs({ ...stored, name: "" }).name).toBe("Dosya")
  })

  it("renders plain text and attributes only, whatever was stored", () => {
    for (const attrs of hostile) {
      const label = JSON.stringify(attrs).slice(0, 80)
      const node = attachment(attrs)
      let spec: readonly unknown[] = []
      expect(() => {
        spec = toDOM(node)
      }, label).not.toThrow()

      const [tag, domAttrs, ...children] = spec
      expect(tag).toBe("a")
      const values = Object.values(domAttrs as Record<string, unknown>)
      expect(values.every((value) => typeof value === "string"), label).toBe(true)
      expect(domAttrs).not.toHaveProperty("href")
      expect(domAttrs).not.toHaveProperty("data-size")
      expect((domAttrs as Record<string, string>)["data-mime-type"]).toBe("application/octet-stream")
      // The name and meta lines are text, never nested markup.
      const texts = children.slice(1).map((child) => (child as unknown[])[2])
      expect(texts.every((text) => typeof text === "string"), label).toBe(true)
      expect(JSON.stringify(spec)).not.toContain("onerror")
    }
  })
})

describe("attachment block on a public page", () => {
  const publicSchema = getSchema([
    StarterKit.configure({ link: false }),
    Link,
    Attachment.configure({ publicToken: "A".repeat(43) }),
  ])
  const publicNode = (attrs: Record<string, unknown>) =>
    publicSchema.nodeFromJSON({ type: "doc", content: [{ type: "attachment", attrs }] }).firstChild!

  it("renders one neutral line for a block without the page's file", () => {
    const dom = toDOM(publicNode({ attachmentId: null, name: "", size: null }))
    expect(JSON.stringify(dom)).toContain("Dosya bulunamadı.")
    expect(JSON.stringify(dom)).not.toContain("href")
    expect(JSON.stringify(dom)).not.toContain("attachment-meta")
  })

  it("downloads the page's own file through the public route", () => {
    const dom = toDOM(publicNode(stored))
    expect(JSON.stringify(dom)).toContain(`/api/public/${"A".repeat(43)}/attachments/${stored.attachmentId}`)
  })
})
