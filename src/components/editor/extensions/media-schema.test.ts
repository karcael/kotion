import { describe, it, expect } from "vitest"
import { getSchema } from "@tiptap/core"
import type { DOMOutputSpec, Node as PMNode } from "@tiptap/pm/model"
import StarterKit from "@tiptap/starter-kit"
import { ImageBlock } from "./image-block"
import { CodeBlock } from "./code-block"
import { Column, Columns, createColumnsContent } from "./columns"

const schema = getSchema([
  StarterKit.configure({ codeBlock: false }),
  ImageBlock,
  CodeBlock,
  Columns,
  Column,
])

const toDOM = (node: PMNode) => node.type.spec.toDOM?.(node) as DOMOutputSpec
const doc = (...content: object[]) => schema.nodeFromJSON({ type: "doc", content })

describe("image node", () => {
  it("loads an image saved before width, alignment and caption existed", () => {
    const old = doc({
      type: "image",
      attrs: { src: "/api/files/u/a.png", alt: "Ekran", title: null, width: null, height: null },
    })
    const image = old.firstChild!
    expect(image.type.name).toBe("image")
    expect(image.attrs).toMatchObject({
      src: "/api/files/u/a.png",
      alt: "Ekran",
      width: null,
      align: "center",
      caption: null,
    })
  })

  it("renders a figure with width, alignment and caption", () => {
    const image = schema.nodes.image.create({
      src: "/a.png",
      alt: "Taslak",
      width: 50,
      align: "left",
      caption: "Yeni ana sayfa taslağı.",
    })
    expect(toDOM(image)).toEqual([
      "figure",
      {
        "data-type": "image",
        class: "image-block",
        "data-align": "left",
        "data-width": 50,
        style: "width: 50%",
      },
      ["img", { src: "/a.png", alt: "Taslak", title: null }],
      ["figcaption", {}, "Yeni ana sayfa taslağı."],
    ])
  })

  it("leaves the caption out when there is none", () => {
    const spec = toDOM(schema.nodes.image.create({ src: "/a.png" })) as readonly unknown[]
    expect(spec).toHaveLength(3)
  })
})

describe("columns node", () => {
  const columns = (attrs: object) =>
    doc({ ...createColumnsContent(2), attrs: { count: 2, ...attrs } }).firstChild!

  it("renders stored percentages as fractions that cannot overflow", () => {
    const [, attrs] = toDOM(columns({ widths: [30, 70] })) as [string, Record<string, string>]
    expect(attrs.style).toBe("grid-template-columns: minmax(0, 30fr) minmax(0, 70fr)")
  })

  it("falls back to equal columns when the widths do not match", () => {
    const [, attrs] = toDOM(columns({ widths: [20, 30, 50] })) as [string, Record<string, string>]
    expect(attrs.style).toBeUndefined()
    expect(attrs["data-columns"]).toBe(2)
  })

  it("builds two to four columns", () => {
    expect(createColumnsContent(1).content).toHaveLength(2)
    expect(createColumnsContent(9).content).toHaveLength(4)
  })
})
