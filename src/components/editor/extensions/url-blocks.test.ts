import { describe, it, expect } from "vitest"
import { getSchema } from "@tiptap/core"
import type { DOMOutputSpec, Node as PMNode, TagParseRule } from "@tiptap/pm/model"
import { EditorState, TextSelection } from "@tiptap/pm/state"
import StarterKit from "@tiptap/starter-kit"
import Link from "@tiptap/extension-link"
import { LinkCard, sanitizeLinkCardAttrs } from "./link-card"
import { EMBED_FRAME_SANDBOX, Embed } from "./embed"
import { emptyParagraphTarget, nextMenuState, singlePastedUrl } from "./url-paste"

const schema = getSchema([StarterKit.configure({ link: false }), Link, LinkCard, Embed])

const toDOM = (node: PMNode) => node.type.spec.toDOM?.(node) as DOMOutputSpec
const flat = (spec: DOMOutputSpec) => JSON.stringify(spec)

/** The parse rule's getAttrs (with Tiptap's attribute handling applied). */
const parseRule = (name: string, index = 0) =>
  (schema.nodes[name].spec.parseDOM as TagParseRule[])[index]

/** A stand-in for a DOM element, enough for the parse rules. */
function fakeElement(
  attributes: Record<string, string>,
  children: Record<string, { text?: string; attrs?: Record<string, string> }> = {}
): HTMLElement {
  const child = (selector: string) => {
    const found = children[selector]
    if (!found) return null
    return {
      textContent: found.text ?? "",
      getAttribute: (name: string) => found.attrs?.[name] ?? null,
    }
  }
  return {
    getAttribute: (name: string) => attributes[name] ?? null,
    querySelector: child,
  } as unknown as HTMLElement
}

describe("link card", () => {
  const card = (attrs: Record<string, unknown>) => schema.nodes.linkCard.create(attrs)

  it("is part of the schema as an atom block", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [
        {
          type: "linkCard",
          attrs: { url: "https://example.com/", title: "Örnek", site: "example.com" },
        },
      ],
    })
    expect(() => doc.check()).not.toThrow()
    expect(schema.nodes.linkCard.spec.atom).toBe(true)
  })

  it("renders a plain card link for export", () => {
    const spec = flat(
      toDOM(
        card({
          url: "https://example.com/yazi",
          title: "Başlık",
          description: "Açıklama.",
          image: "https://cdn.example.com/k.png",
          site: "Örnek",
        })
      )
    )
    expect(spec).toContain('"href":"https://example.com/yazi"')
    expect(spec).toContain('"rel":"noopener noreferrer nofollow"')
    expect(spec).toContain('"referrerpolicy":"no-referrer"')
    expect(spec).toContain('"loading":"lazy"')
    expect(spec).toContain("Başlık")
    expect(spec).toContain('"data-site":"Örnek"')
  })

  it("never renders an unsafe address or picture from stored values", () => {
    const spec = flat(
      toDOM(
        card({
          url: "javascript:alert(1)",
          title: "<script>alert(1)</script>",
          image: "javascript:alert(2)",
        })
      )
    )
    expect(spec).not.toMatch(/javascript:/)
    expect(spec).not.toContain('"img"')
    expect(spec).not.toContain('"a"')

    const local = flat(toDOM(card({ url: "https://ok.example.com/", image: "http://192.168.1.1/x.png" })))
    expect(local).not.toContain("192.168.1.1")
  })

  it("parses a card and validates every value", () => {
    const attrs = parseRule("linkCard").getAttrs!(
      fakeElement(
        { "data-site": "Örnek", url: "javascript:alert(1)", image: "javascript:alert(2)" },
        {
          "a.link-card": { attrs: { href: "https://example.com/" } },
          ".link-card-title:not([data-placeholder])": { text: "  Başlık  " },
          ".link-card-description": { text: "Açıklama." },
          "img.link-card-image": { attrs: { src: "data:image/png;base64,AA" } },
        }
      )
    )
    expect(attrs).toEqual({
      url: "https://example.com/",
      title: "Başlık",
      description: "Açıklama.",
      image: null,
      site: "Örnek",
    })
  })

  it("is not a card without an http or https address", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,x", "/relative", ""]) {
      const result = parseRule("linkCard").getAttrs!(
        fakeElement({}, { "a.link-card": { attrs: { href } } })
      )
      expect(result, href).toBe(false)
    }
  })

  it("cleans stored values", () => {
    expect(
      sanitizeLinkCardAttrs({
        url: "https://user:pw@example.com/",
        title: "a".repeat(400),
        description: 42,
        image: "https://cdn.example.com/a.png",
        site: "\u202eevil",
      })
    ).toEqual({
      url: null,
      title: `${"a".repeat(199)}\u2026`,
      description: null,
      image: "https://cdn.example.com/a.png",
      site: "evil",
    })
  })

  it("drops a picture served by the app itself", () => {
    // The picture would make every reader's browser call the app's own GET
    // endpoints with their session.
    const app = "https://kotion.example.com"
    for (const image of [
      "https://kotion.example.com/api/auth/logout",
      "https://KOTION.example.com:443/api/files/x.png",
      "https://kotion.example.com./api/files/x.png",
    ]) {
      const attrs = sanitizeLinkCardAttrs({ url: "https://example.com/", image }, app)
      expect(attrs.image, image).toBeNull()
    }
    // Another origin, or the same host on another scheme or port, stays.
    for (const image of [
      "https://cdn.example.com/a.png",
      "http://kotion.example.com/a.png",
      "https://kotion.example.com:8443/a.png",
    ]) {
      const attrs = sanitizeLinkCardAttrs({ url: "https://example.com/", image }, app)
      expect(attrs.image, image).toBe(image)
    }
    // Without a known origin (no browser) only the general rules apply.
    expect(
      sanitizeLinkCardAttrs({ image: "https://kotion.example.com/a.png" }, null).image
    ).toBe("https://kotion.example.com/a.png")
  })
})

describe("embed", () => {
  const embed = (attrs: Record<string, unknown>) => schema.nodes.embed.create(attrs)

  it("is part of the schema as an atom block", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [{ type: "embed", attrs: { provider: "youtube", ref: "dQw4w9WgXcQ", start: 30 } }],
    })
    expect(() => doc.check()).not.toThrow()
  })

  it("exports a link to the original page, never a frame", () => {
    const spec = flat(toDOM(embed({ provider: "youtube", ref: "dQw4w9WgXcQ", start: 30 })))
    expect(spec).toContain('"href":"https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s"')
    expect(spec).toContain('"data-provider":"youtube"')
    expect(spec).not.toContain("iframe")
  })

  it("sandboxes the frame without top navigation, forms or downloads", () => {
    // Popups (the provider's "watch on the site" links) open as normal tabs.
    expect(EMBED_FRAME_SANDBOX.split(" ").sort()).toEqual([
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-presentation",
      "allow-same-origin",
      "allow-scripts",
    ])
  })

  it("renders nothing usable for untrusted stored values", () => {
    for (const attrs of [
      { provider: "youtube", ref: "javascript:alert(1)" },
      { provider: "evil", ref: "https://evil.example.com/" },
      { provider: "googleMaps", ref: "!1m2&q=<script>" },
    ]) {
      const spec = flat(toDOM(embed(attrs)))
      expect(spec, JSON.stringify(attrs)).not.toContain("href")
      expect(spec).not.toContain("evil.example.com")
      expect(spec).not.toContain("<script>")
    }
  })

  it("parses its own markup and checks it", () => {
    const rule = parseRule("embed", 0)
    expect(
      rule.getAttrs!(
        fakeElement({ "data-provider": "vimeo", "data-ref": "76979871", "data-start": "12" })
      )
    ).toEqual({ provider: "vimeo", ref: "76979871", start: 12 })
    expect(
      rule.getAttrs!(
        fakeElement({ "data-provider": "youtube", "data-ref": "x\" onload=\"alert(1)" })
      )
    ).toBe(false)
    // Raw attributes named like the node attributes are ignored.
    expect(
      rule.getAttrs!(
        fakeElement({
          "data-provider": "youtube",
          "data-ref": "dQw4w9WgXcQ",
          provider: "evil",
          ref: "javascript:alert(1)",
        })
      )
    ).toEqual({ provider: "youtube", ref: "dQw4w9WgXcQ", start: null })
  })

  it("turns a pasted provider frame into an embed and drops other frames", () => {
    const rule = parseRule("embed", 1)
    expect(rule.tag).toBe("iframe[src]")
    expect(
      rule.getAttrs!(fakeElement({ src: "https://www.youtube.com/embed/dQw4w9WgXcQ?start=5" }))
    ).toEqual({ provider: "youtube", ref: "dQw4w9WgXcQ", start: 5 })
    expect(rule.getAttrs!(fakeElement({ src: "https://evil.example.com/frame" }))).toBe(false)
    expect(rule.getAttrs!(fakeElement({ src: "javascript:alert(1)" }))).toBe(false)
  })
})

describe("url paste", () => {
  it("accepts exactly one http or https address", () => {
    expect(singlePastedUrl(" https://example.com/a?b=c ")).toBe("https://example.com/a?b=c")
    expect(singlePastedUrl("http://example.com")).toBe("http://example.com")
    for (const text of [
      "",
      "example.com",
      "https://example.com and more",
      "https://a.example.com https://b.example.com",
      "javascript:alert(1)",
      "mailto:a@example.com",
      "https://user:pw@example.com/",
      `https://example.com/${"a".repeat(3000)}`,
    ]) {
      expect(singlePastedUrl(text), text).toBeNull()
    }
  })

  const stateWith = (content: unknown[], pos: number) => {
    const doc = schema.nodeFromJSON({ type: "doc", content })
    return EditorState.create({ doc, selection: TextSelection.create(doc, pos) })
  }

  it("offers blocks only in an empty paragraph that can hold them", () => {
    expect(emptyParagraphTarget(stateWith([{ type: "paragraph" }], 1))).toEqual({
      card: true,
      embed: true,
    })
    expect(
      emptyParagraphTarget(
        stateWith([{ type: "paragraph", content: [{ type: "text", text: "metin" }] }], 3)
      )
    ).toBeNull()
    // The first paragraph of a list item cannot be replaced by a block.
    const list = [
      {
        type: "bulletList",
        content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
      },
    ]
    expect(emptyParagraphTarget(stateWith(list, 3))).toEqual({ card: false, embed: false })
    expect(
      emptyParagraphTarget(stateWith([{ type: "codeBlock" }], 1))
    ).toBeNull()
  })

  it("keeps the menu only while the caret stays right after the pasted link", () => {
    const url = "https://example.com/"
    const content = [
      {
        type: "paragraph",
        content: [{ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }],
      },
      { type: "paragraph", content: [{ type: "text", text: "sonraki" }] },
    ]
    const menu = { from: 1, to: 1 + url.length, url, choices: ["link", "card"] as const, active: -1 }
    const identity = (pos: number) => pos
    const open = { ...menu, choices: [...menu.choices] }

    const atEnd = stateWith(content, menu.to)
    expect(nextMenuState(open, undefined, false, identity, atEnd)).toEqual(open)
    expect(nextMenuState(open, { active: 1 }, false, identity, atEnd)?.active).toBe(1)
    expect(nextMenuState(open, { close: true }, false, identity, atEnd)).toBeNull()

    const moved = stateWith(content, menu.to + 3)
    expect(nextMenuState(open, undefined, false, identity, moved)).toBeNull()

    const typed = stateWith(
      [
        {
          type: "paragraph",
          content: [{ type: "text", text: `${url}x` }],
        },
      ],
      menu.to + 1
    )
    expect(nextMenuState(open, undefined, true, identity, typed)).toBeNull()
  })
})
