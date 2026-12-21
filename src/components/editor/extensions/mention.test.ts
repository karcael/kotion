import { describe, it, expect, vi } from "vitest"
import { generateText, getSchema, type JSONContent } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import type { DOMOutputSpec, TagParseRule } from "@tiptap/pm/model"
import {
  MentionNodes,
  applyPageMentionTitles,
  createPageTitleLoader,
  pageMentionIds,
  type PageTitle,
} from "./mention"

const extensions = [StarterKit, ...MentionNodes]
const schema = getSchema(extensions)

const text = (value: string): JSONContent => ({ type: "text", text: value })
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content })

const date = { type: "dateMention", attrs: { date: "2026-12-21" } }
const pageMention = { type: "pageMention", attrs: { pageId: "page1", title: "Haftalık Plan" } }
const person = { type: "personMention", attrs: { userId: "user1", name: "Ayşe Yılmaz" } }

const sentence = paragraph(
  text("Toplantı "),
  date,
  text(" günü, "),
  person,
  text(" ve "),
  pageMention,
  text(" için.")
)

const check = (content: unknown[]) => schema.nodeFromJSON({ type: "doc", content }).check()

const toDOM = (json: unknown): DOMOutputSpec => {
  const node = schema.nodeFromJSON(json)
  return node.type.spec.toDOM!(node)
}

/** Enough of an element for the parse rules, which read attributes and text. */
function element(attrs: Record<string, string>, textContent: string): HTMLElement {
  return {
    getAttribute: (name: string) => attrs[name] ?? null,
    textContent,
  } as unknown as HTMLElement
}

const parseRule = (name: string) => schema.nodes[name].spec.parseDOM![0] as TagParseRule

describe("mention nodes in the schema", () => {
  it("registers three inline atoms", () => {
    for (const name of ["dateMention", "pageMention", "personMention"]) {
      const type = schema.nodes[name]
      expect(type, name).toBeDefined()
      expect(type.isInline).toBe(true)
      expect(type.isAtom).toBe(true)
    }
  })

  it("accepts mentions in text, headings and lists", () => {
    expect(() => check([sentence])).not.toThrow()
    expect(() =>
      check([
        { type: "heading", attrs: { level: 2 }, content: [date] },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [paragraph(person, text(" "), pageMention)] }],
        },
      ])
    ).not.toThrow()
  })

  it("fills in defaults for missing attributes", () => {
    const node = schema.nodeFromJSON({
      type: "paragraph",
      content: [{ type: "dateMention" }, { type: "pageMention" }, { type: "personMention" }],
    })
    expect(node.child(0).attrs).toEqual({ date: null })
    expect(node.child(1).attrs).toEqual({ pageId: null, title: "" })
    expect(node.child(2).attrs).toEqual({ userId: null, name: "" })
  })

  it("reads as plain text", () => {
    const doc = { type: "doc", content: [sentence] }
    expect(generateText(doc, extensions)).toBe(
      "Toplantı 21 Aralık 2026 günü, @Ayşe Yılmaz ve Haftalık Plan için."
    )
  })
})

describe("mention HTML", () => {
  it("writes a date as its full text in a time element", () => {
    expect(toDOM(date)).toEqual([
      "time",
      {
        "data-type": "date-mention",
        datetime: "2026-12-21",
        title: "21 Aralık 2026, Pazartesi",
        class: "mention mention-date",
      },
      "21 Aralık 2026",
    ])
  })

  it("writes a page as a link with its title", () => {
    expect(toDOM(pageMention)).toEqual([
      "a",
      {
        "data-type": "page-mention",
        "data-page-id": "page1",
        "data-page-navigate": "page1",
        href: "/documents/page1",
        class: "mention mention-page",
      },
      "Haftalık Plan",
    ])
  })

  it("never links an id that is not a page id, and hides its stored title", () => {
    const spec = toDOM({
      type: "pageMention",
      attrs: { pageId: "javascript:alert(1)", title: "Gizli Proje" },
    })
    expect(spec).toEqual([
      "span",
      {
        "data-type": "page-mention",
        class: "mention mention-page is-unavailable",
        title: "Bu sayfaya erişilemiyor.",
      },
      "Erişilemeyen Sayfa",
    ])
  })

  it("writes a person as @Name", () => {
    expect(toDOM(person)).toEqual([
      "span",
      { "data-type": "person-mention", "data-user-id": "user1", class: "mention mention-person" },
      "@Ayşe Yılmaz",
    ])
  })

  it("parses its own HTML back, ahead of the link mark", () => {
    const dateRule = parseRule("dateMention")
    expect(dateRule.priority).toBeGreaterThan(50)
    expect(dateRule.getAttrs!(element({ datetime: "2026-12-21" }, "21 Aralık 2026"))).toEqual({
      date: "2026-12-21",
    })

    const pageRule = parseRule("pageMention")
    expect(pageRule.tag).toBe('a[data-type="page-mention"]')
    expect(pageRule.priority).toBeGreaterThan(50)
    expect(pageRule.getAttrs!(element({ "data-page-id": "page1" }, " Haftalık Plan "))).toEqual({
      pageId: "page1",
      title: "Haftalık Plan",
    })

    const personRule = parseRule("personMention")
    expect(personRule.getAttrs!(element({ "data-user-id": "user1" }, "@Ayşe Yılmaz"))).toEqual({
      userId: "user1",
      name: "Ayşe Yılmaz",
    })
  })

  it("reads invalid mentions as plain text", () => {
    expect(parseRule("dateMention").getAttrs!(element({ datetime: "2026-02-31" }, "x"))).toBe(false)
    expect(parseRule("pageMention").getAttrs!(element({ "data-page-id": "../x" }, "x"))).toBe(false)
    expect(parseRule("personMention").getAttrs!(element({ "data-user-id": "user1" }, "@"))).toBe(
      false
    )
  })
})

describe("page mentions in the export", () => {
  const doc = {
    type: "doc",
    content: [
      paragraph(pageMention, text(" "), { ...pageMention }),
      paragraph({ type: "pageMention", attrs: { pageId: "gone", title: "Eski" } }),
      paragraph({ type: "pageMention", attrs: { pageId: "secret", title: "Gizli" } }),
    ],
  }

  it("collects each mentioned page once", () => {
    expect(pageMentionIds(doc)).toEqual(["page1", "gone", "secret"])
    expect(pageMentionIds(null)).toEqual([])
  })

  it("writes current titles and unlinks pages the reader cannot open", () => {
    type Json = { attrs?: Record<string, unknown>; content?: Json[] }
    const titles = new Map<string, PageTitle>([["page1", { id: "page1", title: "Yeni Ad", icon: null }]])
    const result = applyPageMentionTitles(doc, titles, new Set(["gone"])) as Json
    const [first, second, third] = result.content ?? []

    expect(first.content?.[0].attrs).toEqual({ pageId: "page1", title: "Yeni Ad" })
    expect(first.content?.[2].attrs?.title).toBe("Yeni Ad")
    // The stored title is dropped too: the reader cannot open that page.
    expect(second.content?.[0].attrs).toEqual({ pageId: null, title: "" })
    expect(toDOM(second.content?.[0])).toEqual([
      "span",
      {
        "data-type": "page-mention",
        class: "mention mention-page is-unavailable",
        title: "Bu sayfaya erişilemiyor.",
      },
      "Erişilemeyen Sayfa",
    ])
    // Not in either list (the request failed): left as it was.
    expect(third.content?.[0].attrs).toEqual({ pageId: "secret", title: "Gizli" })
    // The original document is not changed.
    expect(pageMention.attrs.title).toBe("Haftalık Plan")
  })
})

describe("createPageTitleLoader", () => {
  function setup(answer: (ids: string[]) => PageTitle[] | null) {
    const fetchTitles = vi.fn(async (ids: string[]) => answer(ids))
    const runs: (() => void)[] = []
    let now = 0
    const loader = createPageTitleLoader({
      fetchTitles,
      schedule: (run) => runs.push(run),
      now: () => now,
    })
    const flush = async () => {
      runs.splice(0).forEach((run) => run())
      await Promise.resolve()
      await Promise.resolve()
    }
    return { loader, fetchTitles, flush, advance: (ms: number) => (now += ms) }
  }

  const readable = (ids: string[]) =>
    ids.filter((id) => id !== "secret").map((id) => ({ id, title: `Sayfa ${id}`, icon: null }))

  it("asks for every page on screen in one request", async () => {
    const { loader, fetchTitles, flush } = setup(readable)
    loader.watch("a")
    loader.watch("b")
    loader.watch("a")
    loader.watch("secret")
    await flush()
    expect(fetchTitles).toHaveBeenCalledTimes(1)
    expect(fetchTitles).toHaveBeenCalledWith(["a", "b", "secret"])
    expect(loader.get("a")).toMatchObject({ kind: "found", title: "Sayfa a" })
    expect(loader.get("secret")).toMatchObject({ kind: "missing" })
  })

  it("splits large pages into requests of a hundred", async () => {
    const { loader, fetchTitles, flush } = setup(readable)
    for (let i = 0; i < 150; i++) loader.watch(`p${i}`)
    await flush()
    expect(fetchTitles.mock.calls.map(([ids]) => ids.length)).toEqual([100, 50])
  })

  it("tells listeners when titles arrive", async () => {
    const { loader, flush } = setup(readable)
    const listener = vi.fn()
    loader.subscribe(listener)
    loader.watch("a")
    await flush()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it("uses known titles while fresh and asks again after a while", async () => {
    const { loader, fetchTitles, flush, advance } = setup(readable)
    loader.watch("a")()
    await flush()
    loader.watch("a")
    await flush()
    expect(fetchTitles).toHaveBeenCalledTimes(1)
    advance(31_000)
    loader.watch("a")
    await flush()
    expect(fetchTitles).toHaveBeenCalledTimes(2)
  })

  it("asks again for the pages on screen when the refresh key changes", async () => {
    const { loader, fetchTitles, flush } = setup(readable)
    loader.refresh(0)
    const stop = loader.watch("a")
    loader.watch("b")()
    await flush()
    loader.refresh(0)
    await flush()
    expect(fetchTitles).toHaveBeenCalledTimes(1)

    loader.refresh(1)
    await flush()
    expect(fetchTitles).toHaveBeenLastCalledWith(["a"])
    stop()
  })

  it("keeps what it knew when a request fails", async () => {
    let fail = false
    const { loader, flush, advance } = setup((ids) => (fail ? null : readable(ids)))
    loader.watch("a")
    await flush()
    fail = true
    advance(31_000)
    loader.watch("a")
    await flush()
    expect(loader.get("a")).toMatchObject({ kind: "found", title: "Sayfa a" })
  })
})
