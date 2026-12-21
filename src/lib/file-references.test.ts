import { createRequire } from "node:module"
import { describe, expect, it } from "vitest"
import { attachmentFilePath, collectFileReferences, uploadPathOfUrl } from "./file-references"

// scripts/orphan-files.cjs carries a copy of this logic so it can run under
// plain node inside the production image. Both copies must pass every case.
const require = createRequire(import.meta.url)
const scriptCopy = require("../../scripts/orphan-files.cjs") as {
  collectFileReferences: typeof collectFileReferences
  attachmentFilePath: typeof attachmentFilePath
}

describe.each([
  ["src/lib/file-references.ts", attachmentFilePath],
  ["scripts/orphan-files.cjs", scriptCopy.attachmentFilePath],
])("attachmentFilePath (%s)", (_name, pathOf) => {
  const stored = "0f3c6b1e-8a43-4c1b-9d5e-2b7f6a1c9e00.pdf"

  it("places a row's file in the page's attachment folder", () => {
    expect(pathOf("cmxw988ji0001yp5zla5j8fah", stored)).toBe(
      `attachments/cmxw988ji0001yp5zla5j8fah/${stored}`
    )
  })

  it("never yields a path outside the attachment folder", () => {
    expect(pathOf("..", stored)).toBeNull()
    expect(pathOf(".", stored)).toBeNull()
    expect(pathOf("../u1", stored)).toBeNull()
    expect(pathOf("a/b", stored)).toBeNull()
    expect(pathOf("a\\b", stored)).toBeNull()
    expect(pathOf("doc1", "../../u1/a.png")).toBeNull()
    expect(pathOf("doc1", "..")).toBeNull()
    expect(pathOf("doc1", ".hidden")).toBeNull()
  })

  it("ignores rows with missing values", () => {
    expect(pathOf("", stored)).toBeNull()
    expect(pathOf("doc1", "")).toBeNull()
    expect(pathOf(null, stored)).toBeNull()
    expect(pathOf("doc1", undefined)).toBeNull()
    expect(pathOf(42, stored)).toBeNull()
  })
})

const image = (src: string) => ({ type: "image", attrs: { src, alt: null, width: null } })
const paragraph = (...content: object[]) => ({ type: "paragraph", content })
const text = (value: string, marks?: object[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) })
const doc = (...content: object[]) => ({ type: "doc", content })

describe.each([
  ["src/lib/file-references.ts", collectFileReferences],
  ["scripts/orphan-files.cjs", scriptCopy.collectFileReferences],
])("collectFileReferences (%s)", (_name, collect) => {
  const refs = (value: unknown) => [...collect(value)].sort()

  it("finds the src of an image node", () => {
    expect(refs(doc(image("/api/files/u1/a.png")))).toEqual(["u1/a.png"])
  })

  it("finds images nested inside tables, columns, toggles and lists", () => {
    const content = doc(
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableCell", content: [image("/api/files/u1/cell.png")] },
              { type: "tableHeader", content: [paragraph(text("Başlık"))] },
            ],
          },
        ],
      },
      {
        type: "columns",
        content: [
          { type: "column", content: [image("/api/files/u1/left.webp")] },
          {
            type: "column",
            content: [
              {
                type: "toggle",
                content: [
                  {
                    type: "bulletList",
                    content: [{ type: "listItem", content: [image("/api/files/u2/deep.gif")] }],
                  },
                ],
              },
            ],
          },
        ],
      }
    )
    expect(refs(content)).toEqual(["u1/cell.png", "u1/left.webp", "u2/deep.gif"])
  })

  it("finds links to uploaded files in link marks", () => {
    const content = doc(
      paragraph(text("rapor", [{ type: "link", attrs: { href: "/api/files/u1/rapor.png" } }]))
    )
    expect(refs(content)).toEqual(["u1/rapor.png"])
  })

  it("accepts absolute addresses on any host", () => {
    expect(refs("https://notlar.example.com/api/files/u1/a.png")).toEqual(["u1/a.png"])
    expect(refs("http://localhost:3000/api/files/u1/b.png")).toEqual(["u1/b.png"])
  })

  it("accepts relative forms", () => {
    expect(refs("api/files/u1/a.png")).toEqual(["u1/a.png"])
    expect(refs("./api/files/u1/b.png")).toEqual(["u1/b.png"])
    expect(refs("../api/files/u1/c.png")).toEqual(["u1/c.png"])
  })

  it("decodes URL-encoded names", () => {
    expect(refs("/api/files/u1/ekran%20g%C3%B6r%C3%BCnt%C3%BCs%C3%BC.png")).toEqual([
      "u1/ekran görüntüsü.png",
    ])
  })

  it("keeps a segment that is not valid percent-encoding as it is", () => {
    expect(refs("/api/files/u1/bad%E0%A4%A.png")).toEqual(["u1/bad%E0%A4%A.png"])
  })

  it("drops query strings and fragments", () => {
    expect(refs("/api/files/u1/a.png?v=2")).toEqual(["u1/a.png"])
    expect(refs("/api/files/u1/b.png#top")).toEqual(["u1/b.png"])
    expect(refs("https://x.test/api/files/u1/c.png?w=200&h=100#x")).toEqual(["u1/c.png"])
  })

  it("finds addresses written inside text and HTML", () => {
    expect(refs("Kapak: /api/files/u1/a.png, logo (/api/files/u1/b.png).")).toEqual([
      "u1/a.png",
      "u1/b.png",
    ])
    expect(refs('<p><img src="/api/files/u1/c.png" alt="x"></p>')).toEqual(["u1/c.png"])
  })

  it("keeps a whole address whose old extension holds a space", () => {
    // Before v1.4.1 the extension was taken from the uploaded file's name.
    expect(refs("/api/files/u1/0f3c.my photo")).toEqual(["u1/0f3c.my", "u1/0f3c.my photo"])
  })

  it("resolves dot segments the way the file route does", () => {
    expect(refs("/api/files/u1/./x/../a.png")).toEqual(["u1/a.png"])
    expect(refs("/api/files/u1/../u2/b.png")).toEqual(["u2/b.png"])
  })

  it("ignores addresses that leave the upload directory", () => {
    expect(refs("/api/files/../../etc/passwd")).toEqual([])
  })

  it("ignores other addresses", () => {
    expect(refs("/api/filesystem/u1/a.png")).toEqual([])
    expect(refs("/api/upload")).toEqual([])
    expect(refs("/myapi/files/u1/a.png")).toEqual([])
    expect(refs("/api/files/")).toEqual([])
    expect(refs("https://example.com/a.png")).toEqual([])
  })

  it("ignores values that hold no text", () => {
    expect(refs(null)).toEqual([])
    expect(refs(undefined)).toEqual([])
    expect(refs(42)).toEqual([])
    expect(refs({ attrs: { width: 50, open: true, caption: null } })).toEqual([])
  })

  it("collects into an existing set across many values", () => {
    const into = new Set<string>()
    collect("Star", into)
    collect("/api/files/u1/cover.webp", into)
    collect(doc(image("/api/files/u1/a.png"), image("/api/files/u1/a.png?v=2")), into)
    expect([...into].sort()).toEqual(["u1/a.png", "u1/cover.webp"])
  })
})

describe("uploadPathOfUrl", () => {
  it("reads the path of a value that is one file address", () => {
    expect(uploadPathOfUrl("/api/files/u1/a.png")).toBe("u1/a.png")
    expect(uploadPathOfUrl("https://notes.example.com/api/files/u1/a.png?v=2")).toBe("u1/a.png")
    expect(uploadPathOfUrl("/api/files/u1/eski%20dosya.png")).toBe("u1/eski dosya.png")
    expect(uploadPathOfUrl(" /api/files/u1/./a.png ")).toBe("u1/a.png")
  })

  it("ignores text that only mentions an address, and other values", () => {
    expect(uploadPathOfUrl("bkz. /api/files/u1/a.png")).toBeNull()
    expect(uploadPathOfUrl("/api/attachments/att1")).toBeNull()
    expect(uploadPathOfUrl("/api/files/")).toBeNull()
    expect(uploadPathOfUrl("/api/files/../../etc/passwd")).toBeNull()
    expect(uploadPathOfUrl(null)).toBeNull()
    expect(uploadPathOfUrl(["/api/files/u1/a.png"])).toBeNull()
  })
})
