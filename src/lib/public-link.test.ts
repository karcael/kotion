import { describe, it, expect } from "vitest"
import { getSchema } from "@tiptap/core"
import { getEditorExtensions } from "@/components/editor/extensions"
import config from "../../next.config"
import {
  PUBLIC_MARK_ATTRS,
  PUBLIC_MARK_RULES,
  PUBLIC_NODE_ATTRS,
  PUBLIC_NODE_RULES,
  PUBLIC_PERSON_NAME,
  PUBLIC_TOKEN_BYTES,
  PUBLIC_UNAVAILABLE_PAGE,
  appHostnames,
  buildPublicDocument,
  generatePublicToken,
  isPublicPath,
  isPublicTokenFormat,
  publicAttachmentUrl,
  publicFileName,
  publicFileUrl,
  publicPageUrl,
  publicReferences,
  type PublicContext,
} from "./public-link"
import { publicFileKey } from "./public-file-key"

const TOKEN = "A".repeat(43)
const headers = (values: Record<string, string>) => ({
  get: (name: string) => values[name.toLowerCase()] ?? null,
})

describe("tokens", () => {
  it("encodes 32 random bytes as 43 base64url characters", () => {
    const bytes = new Uint8Array(PUBLIC_TOKEN_BYTES).map((_, i) => (i * 37 + 251) % 256)
    const token = generatePublicToken((size) => {
      expect(size).toBe(PUBLIC_TOKEN_BYTES)
      return bytes
    })
    expect(token).toBe(Buffer.from(bytes).toString("base64url"))
    expect(token).toHaveLength(43)
    expect(isPublicTokenFormat(token)).toBe(true)
  })

  it("draws a different token each time from the real source", async () => {
    const { randomBytes } = await import("node:crypto")
    const tokens = new Set(Array.from({ length: 50 }, () => generatePublicToken(randomBytes)))
    expect(tokens.size).toBe(50)
    tokens.forEach((token) => expect(isPublicTokenFormat(token)).toBe(true))
  })

  it("refuses a source that returns too few bytes", () => {
    expect(() => generatePublicToken(() => new Uint8Array(8))).toThrow()
  })

  it("accepts only the exact token shape", () => {
    expect(isPublicTokenFormat(TOKEN)).toBe(true)
    expect(isPublicTokenFormat("A".repeat(42))).toBe(false)
    expect(isPublicTokenFormat("A".repeat(44))).toBe(false)
    expect(isPublicTokenFormat(`${"A".repeat(42)}=`)).toBe(false)
    expect(isPublicTokenFormat(`${"A".repeat(42)}/`)).toBe(false)
    expect(isPublicTokenFormat(`${"A".repeat(42)}.`)).toBe(false)
    expect(isPublicTokenFormat(`${"A".repeat(41)}%2`)).toBe(false)
    expect(isPublicTokenFormat("")).toBe(false)
    expect(isPublicTokenFormat(null)).toBe(false)
    expect(isPublicTokenFormat(["A".repeat(43)])).toBe(false)
  })
})

describe("paths and addresses", () => {
  it("knows which paths are public", () => {
    expect(isPublicPath(`/p/${TOKEN}`)).toBe(true)
    expect(isPublicPath(`/api/public/${TOKEN}`)).toBe(true)
    expect(isPublicPath(`/api/public/${TOKEN}/files/u/a.png`)).toBe(true)
    expect(isPublicPath("/p")).toBe(false)
    expect(isPublicPath("/page")).toBe(false)
    expect(isPublicPath("/api/public")).toBe(false)
    expect(isPublicPath("/api/publications")).toBe(false)
    expect(isPublicPath("/documents/p/x")).toBe(false)
    expect(isPublicPath("/api/documents/x/public-link")).toBe(false)
  })

  it("builds the page address from the forwarded host and scheme", () => {
    expect(
      publicPageUrl(
        headers({ "x-forwarded-host": "notes.example.com", "x-forwarded-proto": "https", host: "0.0.0.0:3000" }),
        TOKEN
      )
    ).toBe(`https://notes.example.com/p/${TOKEN}`)
    expect(publicPageUrl(headers({ host: "localhost:3000", "x-forwarded-proto": "http" }), TOKEN)).toBe(
      `http://localhost:3000/p/${TOKEN}`
    )
  })

  it("takes the first forwarded value and defaults to https", () => {
    expect(
      publicPageUrl(headers({ "x-forwarded-host": "a.example, b.example", "x-forwarded-proto": "gopher" }), TOKEN)
    ).toBe(`https://a.example/p/${TOKEN}`)
  })

  it("refuses a malformed host", () => {
    expect(publicPageUrl(headers({ host: "evil.example/path" }), TOKEN)).toBeNull()
    expect(publicPageUrl(headers({ host: "user@evil.example" }), TOKEN)).toBeNull()
    expect(publicPageUrl(headers({}), TOKEN)).toBeNull()
  })

  it("lists the app's host names without ports", () => {
    expect(
      appHostnames(headers({ "x-forwarded-host": "Notes.Example.com.", host: "127.0.0.1:3000" })).sort()
    ).toEqual(["127.0.0.1", "notes.example.com"])
  })

  it("names files by key and extension only, and refuses unsafe attachment ids", () => {
    const key = publicFileKey(TOKEN, "u1/eski dosya.PNG")
    expect(key).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(publicFileName(key, "u1/eski dosya.PNG")).toBe(`${key}.png`)
    expect(publicFileName(key, "u1/README")).toBe(key)
    expect(publicFileName(key, "u1/a.p%2fng")).toBe(key)
    expect(publicFileName(key, "u1/a.verylongextension")).toBe(key)
    expect(publicFileUrl(TOKEN, `${key}.png`)).toBe(`/api/public/${TOKEN}/files/${key}.png`)
    expect(publicAttachmentUrl(TOKEN, "att1")).toBe(`/api/public/${TOKEN}/attachments/att1`)
    expect(publicAttachmentUrl(TOKEN, "../x")).toBeNull()
    expect(publicAttachmentUrl(TOKEN, null)).toBeNull()
  })
})

// A page that holds every node type and mark of the editor.
const text = (value: string, marks?: object[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) })
const paragraph = (...content: object[]) => ({ type: "paragraph", content })

const storedContent = {
  type: "doc",
  secret: "dropped",
  content: [
    { type: "heading", attrs: { level: 2, id: "x" }, content: [text("Başlık")] },
    paragraph(
      text("kalın", [{ type: "bold" }]),
      text("italik", [{ type: "italic" }, { type: "underline" }, { type: "strike" }]),
      text("kod", [{ type: "code" }]),
      text("renkli", [{ type: "textStyle", attrs: { color: "red", font: "x" } }, { type: "highlight", attrs: { color: "yellow" } }]),
      text("dış bağlantı", [{ type: "link", attrs: { href: "https://example.org/a", target: "_self", rel: "opener", class: "x" } }]),
      text("posta", [{ type: "link", attrs: { href: "mailto:a@example.org" } }]),
      text("uygulama içi", [{ type: "link", attrs: { href: "https://notes.example.com/documents/page9" } }]),
      text("göreli", [{ type: "link", attrs: { href: "/documents/page9" } }]),
      text("başka herkese açık", [{ type: "link", attrs: { href: `https://notes.example.com/p/${"B".repeat(43)}` } }]),
      text("betik", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]),
      text("dosya bağlantısı", [{ type: "link", attrs: { href: "/api/files/u1/rapor.png" } }]),
      text("bilinmeyen işaret", [{ type: "comment", attrs: { userId: "u9" } }]),
      { type: "hardBreak" },
      { type: "dateMention", attrs: { date: "2026-12-21" } },
      { type: "pageMention", attrs: { pageId: "page7", title: "Gizli Proje" } },
      { type: "personMention", attrs: { userId: "user5", name: "Ayşe Yılmaz" } }
    ),
    { type: "blockquote", content: [paragraph(text("alıntı"))] },
    { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("madde"))] }] },
    { type: "orderedList", attrs: { start: 3, type: null }, content: [{ type: "listItem", content: [paragraph(text("sıra"))] }] },
    { type: "taskList", content: [{ type: "taskItem", attrs: { checked: true }, content: [paragraph(text("görev"))] }] },
    { type: "codeBlock", attrs: { language: "ts" }, content: [text("const a = 1")] },
    { type: "horizontalRule" },
    { type: "image", attrs: { src: "/api/files/u1/a.png", alt: "Ekran", title: null, width: 50, height: null, align: "center", caption: "Alt yazı" } },
    { type: "image", attrs: { src: "https://cdn.example.org/b.png", alt: null } },
    { type: "image", attrs: { src: "/api/auth/reset", alt: null } },
    { type: "image", attrs: { src: "https://notes.example.com/api/auth/reset", alt: null } },
    {
      type: "columns",
      attrs: { count: 2, widths: [1, 2] },
      content: [
        { type: "column", content: [paragraph(text("sol"))] },
        { type: "column", content: [{ type: "image", attrs: { src: "/api/files/u2/c.png" } }] },
      ],
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          attrs: { height: 40 },
          content: [
            { type: "tableHeader", attrs: { colspan: 1, rowspan: 1, colwidth: [120], textAlign: "left", verticalAlign: null }, content: [paragraph(text("Başlık"))] },
            { type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null, textAlign: null, verticalAlign: "top" }, content: [paragraph(text("hücre"))] },
          ],
        },
      ],
    },
    { type: "callout", attrs: { tone: "warning" }, content: [paragraph(text("dikkat"))] },
    {
      type: "details",
      attrs: { open: true },
      content: [
        { type: "detailsSummary", content: [text("özet")] },
        { type: "detailsContent", content: [paragraph(text("ayrıntı"))] },
      ],
    },
    { type: "pageLink", attrs: { pageId: "page2", title: "Bağlı Sayfa", icon: "/api/files/u3/icon.png" } },
    { type: "pageLink", attrs: { pageId: "page3", title: ["x"], icon: "lucide:Star:#337EA9" } },
    { type: "pageLink", attrs: { pageId: "child1", title: "Eski Bağlantı Adı", icon: "/api/files/u3/old.png" } },
    { type: "pageLink", attrs: { pageId: "child2", title: "Alt", icon: null } },
    { type: "subPage", attrs: { pageId: "child1", title: "Adsız", icon: null } },
    { type: "subPage", attrs: { pageId: "child2", title: "Eski Ad", icon: null } },
    { type: "subPage", attrs: { pageId: "notChild", title: "Başkasının Sayfası", icon: null } },
    { type: "attachment", attrs: { attachmentId: "att1", name: "rapor.pdf", mimeType: "application/pdf", size: 1200 } },
    { type: "attachment", attrs: { attachmentId: "attOther", name: "başka.pdf", mimeType: "application/pdf", size: 10 } },
    { type: "linkCard", attrs: { url: "https://example.org/yazi", title: "Yazı", description: "Açıklama", image: "https://example.org/k.png", site: "Örnek" } },
    { type: "linkCard", attrs: { url: "https://notes.example.com/documents/page9", title: "İç", description: null, image: "/api/files/u1/hidden.png", site: null } },
    { type: "embed", attrs: { provider: "youtube", ref: "dQw4w9WgXcQ", start: 10 } },
    { type: "unknownBlock", attrs: { userId: "u1" }, content: [paragraph(text("gizli"))] },
  ],
}

const ctx: PublicContext = {
  token: TOKEN,
  appHosts: ["notes.example.com"],
  childPages: new Map([
    ["child1", { title: "Alt Sayfa Bir", icon: "lucide:Book:#337EA9" }],
    ["child2", { title: "Alt Sayfa İki", icon: "/api/files/u4/child-icon.png" }],
  ]),
  ownAttachments: new Set(["att1"]),
  fileKey: (path) => publicFileKey(TOKEN, path),
}

/** Public address of an upload path under the test token. */
const fileUrl = (path: string) =>
  publicFileUrl(TOKEN, publicFileName(publicFileKey(TOKEN, path), path))

const build = () =>
  buildPublicDocument(
    {
      title: "Yayımlanan Sayfa",
      icon: "/api/files/u1/icon.png",
      coverImage: "/api/files/u1/cover.jpg",
      content: storedContent,
    },
    ctx
  )

type J = Record<string, unknown> & { content?: J[]; attrs?: Record<string, unknown>; marks?: J[] }

const blocks = () => (build().document.content as J).content!
const block = (type: string, index = 0) => blocks().filter((b) => b.type === type)[index]
const inline = () => blocks()[1].content!

describe("buildPublicDocument", () => {
  it("covers every node type and mark of the editor schema", () => {
    const schema = getSchema(getEditorExtensions())
    expect(Object.keys(PUBLIC_NODE_ATTRS).sort()).toEqual(Object.keys(schema.nodes).sort())
    expect(Object.keys(PUBLIC_MARK_ATTRS).sort()).toEqual(Object.keys(schema.marks).sort())
    for (const [name, type] of Object.entries(schema.nodes)) {
      expect(PUBLIC_NODE_ATTRS[name], name).toEqual(Object.keys(type.spec.attrs ?? {}))
    }
    for (const [name, attrs] of Object.entries(PUBLIC_MARK_ATTRS)) {
      const known = Object.keys(schema.marks[name].spec.attrs ?? {})
      attrs.forEach((attr) => expect(known, `${name}.${attr}`).toContain(attr))
    }
  })

  it("produces content the editor schema accepts", () => {
    const schema = getSchema(getEditorExtensions())
    expect(() => schema.nodeFromJSON(build().document.content)).not.toThrow()
  })

  it("never lets out page ids, user ids, names or mentioned page titles", () => {
    const json = JSON.stringify(build().document)
    for (const secret of [
      "page7", "page2", "page3", "page9", "child1", "child2", "notChild", "user5",
      "Ayşe", "Gizli Proje", "Başkasının Sayfası", "Eski Ad", "attOther", "u9",
      "secret", "unknownBlock", "gizli", "/documents/", "/api/files/", "/api/auth",
      "u1/", "u2/", "u3/", "u4/", "Bağlı Sayfa", "Eski Bağlantı Adı", "başka.pdf",
    ]) {
      expect(json, secret).not.toContain(secret)
    }
  })

  it("rewrites uploaded files to opaque public addresses and lists exactly those", () => {
    const { document, files } = build()
    expect(document.icon).toBe(fileUrl("u1/icon.png"))
    expect(document.coverImage).toBe(fileUrl("u1/cover.jpg"))
    expect(block("image").attrs!.src).toBe(fileUrl("u1/a.png"))
    expect([...files.values()].sort()).toEqual([
      "u1/a.png", "u1/cover.jpg", "u1/icon.png", "u1/rapor.png", "u2/c.png",
    ])
    for (const [name, path] of files) {
      expect(fileUrl(path)).toBe(`/api/public/${TOKEN}/files/${name}`)
    }
  })

  it("gives the same file a different address under another token", () => {
    expect(publicFileKey(TOKEN, "u1/a.png")).not.toBe(publicFileKey("B".repeat(43), "u1/a.png"))
    expect(publicFileKey(TOKEN, "u1/a.png")).not.toBe(publicFileKey(TOKEN, "u1/b.png"))
    expect(publicFileKey(TOKEN, "u1/a.png")).toBe(publicFileKey(TOKEN, "u1/a.png"))
  })

  it("keeps external pictures and drops addresses into the app", () => {
    expect(block("image", 1).attrs!.src).toBe("https://cdn.example.org/b.png")
    expect(block("image", 2).attrs!.src).toBeNull()
    expect(block("image", 3).attrs!.src).toBeNull()
    const image = block("image").attrs!
    expect(image).toMatchObject({ alt: "Ekran", width: 50, align: "center", caption: "Alt yazı" })
  })

  it("keeps external links, mail links and other public pages; drops the rest", () => {
    const hrefOf = (label: string) => {
      const node = inline().find((n) => n.text === label)!
      return node.marks?.find((m) => m.type === "link")?.attrs?.href ?? null
    }
    expect(hrefOf("dış bağlantı")).toBe("https://example.org/a")
    expect(hrefOf("posta")).toBe("mailto:a@example.org")
    expect(hrefOf("başka herkese açık")).toBe(`https://notes.example.com/p/${"B".repeat(43)}`)
    expect(hrefOf("uygulama içi")).toBeNull()
    expect(hrefOf("göreli")).toBeNull()
    expect(hrefOf("betik")).toBeNull()
    expect(hrefOf("dosya bağlantısı")).toBe(fileUrl("u1/rapor.png"))
    // The text of a removed link stays.
    expect(inline().some((n) => n.text === "uygulama içi")).toBe(true)
    // The link keeps only its address: target, rel and class come from the editor.
    const link = inline().find((n) => n.text === "dış bağlantı")!.marks![0]
    expect(link).toEqual({ type: "link", attrs: { href: "https://example.org/a" } })
  })

  it("keeps formatting marks with their allowed attributes only", () => {
    const colored = inline().find((n) => n.text === "renkli")!
    expect(colored.marks).toEqual([
      { type: "textStyle", attrs: { color: "red" } },
      { type: "highlight", attrs: { color: "yellow" } },
    ])
    expect(inline().find((n) => n.text === "bilinmeyen işaret")!.marks).toBeUndefined()
  })

  it("turns page mentions into the unavailable label and person mentions into @Kişi", () => {
    expect(inline().find((n) => n.type === "pageMention")!.attrs).toEqual({ pageId: null, title: "" })
    expect(inline().find((n) => n.type === "personMention")!.attrs).toEqual({
      userId: null,
      name: PUBLIC_PERSON_NAME,
    })
    expect(inline().find((n) => n.type === "dateMention")!.attrs).toEqual({ date: "2026-12-21" })
  })

  it("treats page links like sub-page blocks: current title of direct children only", () => {
    const unavailable = { pageId: null, title: PUBLIC_UNAVAILABLE_PAGE, icon: null }
    expect(block("pageLink", 0).attrs).toEqual(unavailable)
    expect(block("pageLink", 1).attrs).toEqual(unavailable)
    expect(block("pageLink", 2).attrs).toEqual({
      pageId: null,
      title: "Alt Sayfa Bir",
      icon: "lucide:Book:#337EA9",
    })
    // The child's picture icon is not shown, and its file is not served.
    expect(block("pageLink", 3).attrs).toEqual({ pageId: null, title: "Alt Sayfa İki", icon: null })
    expect([...build().files.values()]).not.toContain("u3/icon.png")
    expect([...build().files.values()]).not.toContain("u3/old.png")
  })

  it("shows a linked page's icon only when it is plain text or a lucide name", () => {
    const iconFor = (icon: string | null) =>
      (
        (
          buildPublicDocument(
            {
              title: "T",
              icon: null,
              coverImage: null,
              content: { type: "doc", content: [{ type: "pageLink", attrs: { pageId: "c" } }] },
            },
            { ...ctx, childPages: new Map([["c", { title: "C", icon }]]) }
          ).document.content as J
        ).content![0].attrs as Record<string, unknown>
      ).icon
    expect(iconFor("📘")).toBe("📘")
    expect(iconFor("lucide:Star:#337EA9")).toBe("lucide:Star:#337EA9")
    expect(iconFor("lucide:Star")).toBe("lucide:Star")
    for (const unsafe of [
      "/api/files/u1/a.png", "https://cdn.example.org/a.png", "HTTP://x", "data:image/png;base64,AA",
      "javascript:alert(1)", "lucide:Star:red;background:url(x)", "a/b", "x".repeat(40), " ", null,
    ]) {
      expect(iconFor(unsafe), String(unsafe)).toBeNull()
    }
  })

  it("shows the current title of direct children only, never their picture icon", () => {
    expect(block("subPage", 0).attrs).toEqual({
      pageId: null,
      title: "Alt Sayfa Bir",
      icon: "lucide:Book:#337EA9",
    })
    expect(block("subPage", 1).attrs).toEqual({ pageId: null, title: "Alt Sayfa İki", icon: null })
    expect(block("subPage", 2).attrs).toEqual({
      pageId: null,
      title: PUBLIC_UNAVAILABLE_PAGE,
      icon: null,
    })
  })

  it("keeps only the page's own attachments and nothing about the others", () => {
    const { attachments } = build()
    expect(block("attachment", 0).attrs).toEqual({
      attachmentId: "att1",
      name: "rapor.pdf",
      mimeType: "application/pdf",
      size: 1200,
    })
    expect(block("attachment", 1).attrs).toEqual({
      attachmentId: null,
      name: "",
      mimeType: "application/octet-stream",
      size: null,
    })
    expect([...attachments]).toEqual(["att1"])
  })

  it("keeps external link cards and empties cards that lead into the app", () => {
    expect(block("linkCard", 0).attrs).toEqual({
      url: "https://example.org/yazi",
      title: "Yazı",
      description: "Açıklama",
      image: "https://example.org/k.png",
      site: "Örnek",
    })
    expect(block("linkCard", 1).attrs).toMatchObject({ url: null, image: null })
    expect([...build().files.values()]).not.toContain("u1/hidden.png")
  })

  it("keeps the remaining blocks as they are", () => {
    expect(block("embed").attrs).toEqual({ provider: "youtube", ref: "dQw4w9WgXcQ", start: 10 })
    expect(block("heading").attrs).toEqual({ level: 2 })
    expect(block("callout").attrs).toEqual({ tone: "warning" })
    expect(block("columns").attrs).toEqual({ count: 2, widths: [1, 2] })
    expect(block("codeBlock").content).toEqual([{ type: "text", text: "const a = 1" }])
    expect(blocks().some((b) => b.type === "unknownBlock")).toBe(false)
  })

  it("drops what is not a node and survives hostile input", () => {
    const deep: Record<string, unknown> = { type: "paragraph", content: [] }
    let cursor = deep
    for (let i = 0; i < 5000; i++) {
      const next = { type: "blockquote", content: [] as unknown[] }
      ;(cursor.content as unknown[]).push(next)
      cursor = next
    }
    const result = buildPublicDocument(
      {
        title: "T",
        icon: "javascript:alert(1)",
        coverImage: "/api/auth/reset",
        content: { type: "doc", content: [null, 4, "x", { type: "__proto__" }, { type: "constructor" }, deep] },
      },
      ctx
    )
    // Not an address: the page icon shows it as text, like an emoji.
    expect(result.document.icon).toBe("javascript:alert(1)")
    expect(result.document.coverImage).toBeNull()
    const content = (result.document.content as J).content!
    expect(content).toHaveLength(1)
  })

  it("handles a page without content", () => {
    const { document, files } = buildPublicDocument(
      { title: "Boş", icon: null, coverImage: "https://cdn.example.org/c.jpg", content: null },
      ctx
    )
    expect(document).toEqual({ title: "Boş", icon: null, coverImage: "https://cdn.example.org/c.jpg", content: null })
    expect(files.size).toBe(0)
  })
})

describe("addresses the visitor's browser loads", () => {
  const OTHER = "B".repeat(43)
  const srcOf = (src: unknown, appHosts = ["notes.example.com", "127.0.0.1"]) =>
    (
      (
        buildPublicDocument(
          { title: "T", icon: null, coverImage: null, content: { type: "doc", content: [{ type: "image", attrs: { src } }] } },
          { ...ctx, appHosts }
        ).document.content as J
      ).content![0].attrs as Record<string, unknown>
    ).src

  it("drops every address into the app, public routes included", () => {
    for (const src of [
      `/p/${OTHER}`,
      `/api/public/${OTHER}`,
      `/api/public/${OTHER}/files/abc.png`,
      `https://notes.example.com/p/${OTHER}`,
      `https://notes.example.com/api/public/${OTHER}/files/abc.png`,
      "https://notes.example.com./api/auth/logout",
      "https://NOTES.EXAMPLE.COM/api/auth/logout",
      "https://Notes.Example.Com.:443/x.png",
      "https://user:pass@notes.example.com/x.png",
      "https://evil.example@notes.example.com/x.png",
      "https://notes.example.com\\@evil.example/x.png",
      "http://127.0.0.1:3000/api/auth/logout",
      "//notes.example.com/x.png",
      "//evil.example/x.png",
      "api/auth/logout",
      "javascript:alert(1)",
      "ftp://evil.example/x.png",
    ]) {
      expect(srcOf(src), src).toBeNull()
    }
  })

  it("keeps outside pictures and inline image data", () => {
    expect(srcOf("https://cdn.example.org/b.png")).toBe("https://cdn.example.org/b.png")
    expect(srcOf("https://notes.example.com.evil.example/b.png")).toBe("https://notes.example.com.evil.example/b.png")
    expect(srcOf("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA")
  })

  it("applies the same rule to the cover and to link card pictures", () => {
    const result = buildPublicDocument(
      {
        title: "T",
        icon: `https://notes.example.com/p/${OTHER}`,
        coverImage: `https://notes.example.com/api/public/${OTHER}/files/a.png`,
        content: {
          type: "doc",
          content: [{ type: "linkCard", attrs: { url: `https://notes.example.com/p/${OTHER}`, image: `https://notes.example.com/p/${OTHER}` } }],
        },
      },
      ctx
    )
    expect(result.document.icon).toBeNull()
    expect(result.document.coverImage).toBeNull()
    const card = (result.document.content as J).content![0].attrs!
    // The card is clicked, so another public page may stay as its address,
    // but never as its picture.
    expect(card.url).toBe(`https://notes.example.com/p/${OTHER}`)
    expect(card.image).toBeNull()
  })

  it("keeps links to other public pages, also with odd host spelling, but no other app link", () => {
    const hrefOf = (href: string) => {
      const doc = buildPublicDocument(
        { title: "T", icon: null, coverImage: null, content: { type: "doc", content: [paragraph(text("x", [{ type: "link", attrs: { href } }]))] } },
        ctx
      ).document.content as J
      return doc.content![0].content![0].marks?.[0]?.attrs?.href ?? null
    }
    expect(hrefOf(`https://NOTES.example.com./p/${OTHER}`)).toBe(`https://notes.example.com./p/${OTHER}`)
    expect(hrefOf(`/p/${OTHER}`)).toBeNull()
    expect(hrefOf(`https://notes.example.com/api/public/${OTHER}`)).toBeNull()
    expect(hrefOf("https://user@notes.example.com/documents/x")).toBeNull()
  })
})

describe("which files become servable", () => {
  const filesOf = (content: unknown, extra: Partial<{ icon: string; coverImage: string }> = {}) =>
    [
      ...buildPublicDocument(
        { title: "T", icon: extra.icon ?? null, coverImage: extra.coverImage ?? null, content },
        ctx
      ).files.values(),
    ].sort()

  it("serves files only from picture sources, cover, icon and link addresses", () => {
    expect(
      filesOf(
        {
          type: "doc",
          content: [
            { type: "image", attrs: { src: "/api/files/u1/a.png" } },
            paragraph(text("x", [{ type: "link", attrs: { href: "/api/files/u1/b.pdf" } }])),
          ],
        },
        { icon: "/api/files/u1/i.png", coverImage: "/api/files/u1/c.png" }
      )
    ).toEqual(["u1/a.png", "u1/b.pdf", "u1/c.png", "u1/i.png"])
  })

  it("never serves a file that a text attribute or text only mentions", () => {
    const content = {
      type: "doc",
      content: [
        { type: "image", attrs: { src: "https://cdn.example.org/a.png", caption: "/api/files/u9/x.png", alt: "/api/files/u9/y.png", title: "/api/files/u9/z.png" } },
        { type: "codeBlock", attrs: { language: "/api/files/u9/l.png" }, content: [text("/api/files/u9/code.png")] },
        { type: "linkCard", attrs: { url: "https://example.org", title: "/api/files/u9/t.png", image: "/api/files/u9/card.png", site: "/api/files/u9/s.png" } },
        { type: "embed", attrs: { provider: "/api/files/u9/p.png", ref: "/api/files/u9/r.png" } },
        { type: "callout", attrs: { tone: "/api/files/u9/tone.png" }, content: [paragraph(text("/api/files/u9/t2.png"))] },
        { type: "attachment", attrs: { attachmentId: "att1", name: "/api/files/u9/n.png" } },
        { type: "subPage", attrs: { pageId: "x", icon: "/api/files/u9/sp.png" } },
        paragraph(text("x", [{ type: "link", attrs: { href: "https://example.org", title: "/api/files/u9/lt.png" } }, { type: "textStyle", attrs: { color: "/api/files/u9/c.png" } }])),
      ],
    }
    expect(filesOf(content)).toEqual([])
    const doc = buildPublicDocument({ title: "T", icon: null, coverImage: null, content }, ctx).document.content as J
    // The text stays as the author wrote it; it is not an address here.
    expect(doc.content![0].attrs!.caption).toBe("/api/files/u9/x.png")
  })
})

describe("attribute types", () => {
  const nodeWith = (type: string, attrs: unknown) =>
    (buildPublicDocument(
      { title: "T", icon: null, coverImage: null, content: { type: "doc", content: [{ type, attrs }] } },
      ctx
    ).document.content as J).content![0]

  it("gives every allowed attribute the editor's default when it is missing", () => {
    const schema = getSchema(getEditorExtensions())
    for (const [name, rules] of Object.entries(PUBLIC_NODE_RULES)) {
      for (const [attr, rule] of Object.entries(rules)) {
        const spec = schema.nodes[name].spec.attrs![attr] as { default?: unknown }
        expect(rule(undefined), `${name}.${attr}`).toEqual(spec.default ?? null)
      }
    }
    for (const [name, rules] of Object.entries(PUBLIC_MARK_RULES)) {
      for (const [attr, rule] of Object.entries(rules)) {
        const spec = schema.marks[name].spec.attrs![attr] as { default?: unknown }
        expect(rule(undefined), `${name}.${attr}`).toEqual(spec.default ?? null)
      }
    }
  })

  it("replaces values of the wrong type with the default", () => {
    const hostile: unknown[] = [{ a: 1 }, ["x"], 12, "12", true, null, Infinity, NaN, -1, 1.5, { toString: "x" }]
    for (const [type, rules] of Object.entries(PUBLIC_NODE_RULES)) {
      for (const attr of Object.keys(rules)) {
        for (const value of hostile) {
          const node = nodeWith(type, { [attr]: value })
          if (!node || !node.attrs) continue
          const out = node.attrs[attr]
          const ok =
            out === null ||
            typeof out === "string" ||
            typeof out === "boolean" ||
            (typeof out === "number" && Number.isFinite(out)) ||
            (Array.isArray(out) && out.every((n) => typeof n === "number" && Number.isFinite(n)))
          expect(ok, `${type}.${attr} = ${JSON.stringify(value)}`).toBe(true)
        }
      }
    }
    expect(nodeWith("heading", { level: "2" }).attrs).toEqual({ level: 1 })
    expect(nodeWith("heading", { level: 9 }).attrs).toEqual({ level: 1 })
    expect(nodeWith("image", { width: "50%; background:url(/api/auth/logout)", align: 3, caption: { x: 1 } }).attrs).toMatchObject({ width: null, align: "center", caption: null })
    expect(nodeWith("tableRow", { height: "1px; background:url(/x)" }).attrs).toEqual({ height: null })
    expect(nodeWith("taskItem", { checked: "true" }).attrs).toEqual({ checked: false })
    expect(nodeWith("details", { open: 0 }).attrs).toEqual({ open: true })
    expect(nodeWith("columns", { count: "3", widths: "1,2" }).attrs).toEqual({ count: 2, widths: null })
    expect(nodeWith("columns", { count: 9, widths: [1, -1] }).attrs).toEqual({ count: 2, widths: null })
    expect(nodeWith("embed", { provider: ["youtube"], ref: { id: 1 }, start: "10" }).attrs).toEqual({ provider: null, ref: null, start: null })
    expect(nodeWith("attachment", { attachmentId: "att1", name: 5, mimeType: ["x"], size: "12" }).attrs).toEqual({
      attachmentId: "att1", name: "", mimeType: "application/octet-stream", size: null,
    })
  })

  it("accepts colwidth only as an array of widths, or null", () => {
    const cell = (colwidth: unknown) => nodeWith("tableCell", { colwidth }).attrs!.colwidth
    expect(cell([120, 0])).toEqual([120, 0])
    expect(cell(null)).toBeNull()
    for (const bad of [120, "120", { 0: 120, length: 1 }, [120, "x"], [-1], [NaN], [[120]], [{}], new Array(3), Array(2000).fill(1)]) {
      expect(cell(bad), JSON.stringify(bad)).toBeNull()
    }
    expect(nodeWith("tableCell", { colspan: 0, rowspan: "2" }).attrs).toMatchObject({ colspan: 1, rowspan: 1 })
  })

  it("survives deep nesting and prototype keys inside attributes", () => {
    let deep: unknown = "x"
    for (let i = 0; i < 10_000; i++) deep = { a: deep }
    const poisoned = JSON.parse('{"__proto__": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}, "level": 2}')
    expect(nodeWith("heading", poisoned).attrs).toEqual({ level: 2 })
    expect(nodeWith("image", { src: deep, caption: deep, width: deep }).attrs).toMatchObject({ src: null, caption: null, width: null })
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    const marks = (buildPublicDocument(
      { title: "T", icon: null, coverImage: null, content: { type: "doc", content: [paragraph(text("x", [{ type: "textStyle", attrs: { color: deep } }, { type: "highlight", attrs: poisoned }]))] } },
      ctx
    ).document.content as J).content![0].content![0].marks
    expect(marks).toEqual([
      { type: "textStyle", attrs: { color: null } },
      { type: "highlight", attrs: { color: null } },
    ])
  })

  it("forces the root to be a doc node", () => {
    for (const root of [{ type: "paragraph", content: [text("x")] }, { type: "image", attrs: { src: "/api/files/u1/a.png" } }, "doc", 5, [{ type: "doc" }], { type: "__proto__" }]) {
      const result = buildPublicDocument({ title: "T", icon: null, coverImage: null, content: root }, ctx)
      expect(result.document.content, JSON.stringify(root)).toEqual({ type: "doc", content: [{ type: "paragraph" }] })
      expect(result.files.size).toBe(0)
    }
  })
})

describe("publicReferences", () => {
  it("lists linked page and attachment ids, ignoring unsafe ones", () => {
    const refs = publicReferences({
      type: "doc",
      content: [
        ...storedContent.content,
        { type: "subPage", attrs: { pageId: "../x" } },
        { type: "attachment", attrs: { attachmentId: { id: 1 } } },
      ],
    })
    expect(refs.pages.sort()).toEqual(["child1", "child2", "notChild", "page2", "page3"])
    expect(refs.attachments.sort()).toEqual(["att1", "attOther"])
  })
})

describe("response headers for public paths", () => {
  it("come after the general rule, so the stricter values win", async () => {
    const rules = await config.headers!()
    const general = rules.findIndex((r) => r.source === "/:path*")
    for (const source of ["/p/:path*", "/api/public/:path*"]) {
      const index = rules.findIndex((r) => r.source === source)
      expect(index, source).toBeGreaterThan(general)
      const value = (key: string) => rules[index].headers.find((h) => h.key === key)?.value
      expect(value("Referrer-Policy")).toBe("no-referrer")
      expect(value("X-Robots-Tag")).toBe("noindex, nofollow")
      expect(value("Cache-Control")).toBe("no-store")
    }
  })
})
