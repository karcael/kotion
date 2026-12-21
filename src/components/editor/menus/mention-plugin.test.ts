import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getSchema, type Editor } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { EditorState, TextSelection } from "@tiptap/pm/state"
import {
  MENTION_KEY,
  MentionSource,
  buildMentionSections,
  createMentionPlugins,
  dismissMentionTransaction,
  knownPages,
  mentionContent,
  mentionScopeAt,
  shouldShowMention,
  startScopedMention,
  type MentionDataSource,
  type MentionFetchers,
  type MentionPage,
  type MentionSnapshot,
  type PageResults,
} from "./mention-plugin"

const TODAY = "2026-12-21"
const schema = getSchema([StarterKit])

const PEOPLE = [
  { id: "u1", name: "Ali Veli" },
  { id: "u2", name: "Ayşe Yılmaz" },
]

const page = (id: string, title: string): MentionPage => ({ id, title, icon: null })
const done = (pages: MentionPage[], complete = true): PageResults => ({
  status: "done",
  pages,
  complete,
  at: 0,
})

function snapshot(overrides: Partial<MentionSnapshot> = {}): MentionSnapshot {
  return {
    pageId: "page-0",
    people: { status: "done", pageId: "page-0", people: PEOPLE, at: 0 },
    pages: new Map(),
    ...overrides,
  }
}

const sections = (query: string, snap = snapshot(), scope: "all" | "page" | "person" = "all") =>
  buildMentionSections({ query, scope, snapshot: snap, today: TODAY })

const titles = (query: string, snap = snapshot(), scope: "all" | "page" | "person" = "all") =>
  sections(query, snap, scope).map((s) => [s.group, s.rows.map((r) => r.title), s.loading])

describe("buildMentionSections", () => {
  it("offers dates, people and loading pages for a bare @", () => {
    expect(titles("")).toEqual([
      ["Tarih", ["Bugün", "Yarın"], false],
      ["Kişiler", ["Ali Veli", "Ayşe Yılmaz"], false],
      ["Sayfalar", [], true],
    ])
  })

  it("shows the recent pages for a bare @, without the open page", () => {
    const pages = new Map([["", done([page("page-0", "Bu Sayfa"), page("p1", ""), page("p2", "Plan")])]])
    expect(titles("", snapshot({ pages }))[2]).toEqual(["Sayfalar", ["Adsız", "Plan"], false])
  })

  it("filters people with Turkish folding and marks the match", () => {
    const [people] = sections("AYS")
    expect(people.group).toBe("Kişiler")
    expect(people.rows.map((r) => r.title)).toEqual(["Ayşe Yılmaz"])
    expect(people.rows[0].range).toEqual({ start: 0, end: 3 })
    expect(people.rows[0].choice).toEqual({ kind: "person", person: PEOPLE[1] })
  })

  it("offers a parsed date when the query is one", () => {
    expect(titles("yar")[0]).toEqual(["Tarih", ["Yarın"], false])
    const [dates] = sections("25.12.2026")
    expect(dates.rows[0].choice).toEqual({ kind: "date", date: "2026-12-25" })
  })

  it("keeps only pages whose title matches", () => {
    // The search also returns pages that matched in their text.
    const pages = new Map([["plan", done([page("p1", "Haftalık Plan"), page("p2", "Notlar")])]])
    expect(titles("plan", snapshot({ pages }))).toEqual([["Sayfalar", ["Haftalık Plan"], false]])
  })

  it("limits the groups to the scope", () => {
    expect(titles("", snapshot(), "person")).toEqual([
      ["Kişiler", ["Ali Veli", "Ayşe Yılmaz"], false],
    ])
    expect(titles("", snapshot(), "page")).toEqual([["Sayfalar", [], true]])
  })

  it("shows people as loading until they arrive, and drops them on failure", () => {
    expect(titles("a", snapshot({ people: { status: "idle" } }), "person")).toEqual([
      ["Kişiler", [], true],
    ])
    expect(
      titles("a", snapshot({ people: { status: "failed", pageId: "page-0" } }), "person")
    ).toEqual([])
  })
})

describe("knownPages", () => {
  it("answers from a complete search for a shorter query", () => {
    const pages = new Map([["pl", done([page("a", "Plan A"), page("b", "Plan B")])]])
    expect(knownPages(pages, "plan b")).toEqual({
      pages: [page("a", "Plan A"), page("b", "Plan B")],
      loading: false,
    })
  })

  it("keeps waiting when the shorter search hit its limit, showing its pages meanwhile", () => {
    const pages = new Map([["p", done([page("a", "Plan A")], false)]])
    expect(knownPages(pages, "pla")).toEqual({ pages: [page("a", "Plan A")], loading: true })
  })

  it("does not use the recent pages as a search", () => {
    const pages = new Map([["", done([page("a", "Plan A")])]])
    expect(knownPages(pages, "plan")).toEqual({ pages: [], loading: true })
  })

  it("treats a failed search as empty", () => {
    const pages = new Map<string, PageResults>([["plan", { status: "failed" }]])
    expect(knownPages(pages, "plan")).toEqual({ pages: [], loading: false })
  })
})

describe("shouldShowMention", () => {
  const show = (query: string, snap = snapshot()) =>
    shouldShowMention({ query, scope: "all", snapshot: snap, today: TODAY })
  const nothingFound = snapshot({ pages: new Map([["zz", done([])]]) })

  it("shows the menu for a bare @", () => {
    expect(show("")).toBe(true)
  })

  it("stays closed when the text starts with a space or reads like a sentence", () => {
    expect(show(" ali")).toBe(false)
    expect(show("bir iki üç dört beş")).toBe(false)
    expect(show("a".repeat(41))).toBe(false)
  })

  it("closes once nothing matches, and stays open while pages may still come", () => {
    expect(show("zzq", nothingFound)).toBe(false)
    expect(show("zzq")).toBe(true)
  })
})

describe("mentionContent", () => {
  it("builds the node of each choice", () => {
    expect(mentionContent({ kind: "date", date: TODAY })).toEqual({
      type: "dateMention",
      attrs: { date: TODAY },
    })
    expect(mentionContent({ kind: "person", person: PEOPLE[0] })).toEqual({
      type: "personMention",
      attrs: { userId: "u1", name: "Ali Veli" },
    })
    expect(mentionContent({ kind: "page", page: page("p1", "Plan") })).toEqual({
      type: "pageMention",
      attrs: { pageId: "p1", title: "Plan" },
    })
  })
})

describe("mention menu plugins", () => {
  // The suggestion plugin reads only these two fields from the editor while it
  // computes its state.
  const editor = { isEditable: true, view: { composing: false } } as unknown as Editor

  let current = snapshot({ pages: new Map([["zz", done([])]]) })
  const source: MentionDataSource = {
    getSnapshot: () => current,
    subscribe: () => () => {},
    dispose: () => {},
  }

  beforeEach(() => {
    current = snapshot({ pages: new Map([["zz", done([])]]) })
  })

  function createState(doc = schema.node("doc", null, [schema.node("paragraph")])) {
    const state = EditorState.create({
      schema,
      doc,
      plugins: createMentionPlugins({
        editor,
        source,
        render: () => ({}),
        today: () => TODAY,
      }),
    })
    return state.apply(state.tr.setSelection(TextSelection.atStart(state.doc)))
  }

  const type = (state: EditorState, text: string) => state.apply(state.tr.insertText(text))
  const backspace = (state: EditorState, count = 1) => {
    const { from } = state.selection
    return state.apply(state.tr.delete(from - count, from))
  }
  const menu = (state: EditorState) =>
    MENTION_KEY.getState(state) as { active: boolean; query: string | null; range: { from: number } }

  it("opens on @ and follows the query, spaces included", () => {
    let state = type(createState(), "@")
    expect(menu(state)).toMatchObject({ active: true, query: "" })
    state = type(state, "ali v")
    expect(menu(state)).toMatchObject({ active: true, query: "ali v" })
  })

  it("opens after a space or punctuation but not inside a word or an address", () => {
    expect(menu(type(createState(), "Bak @a")).active).toBe(true)
    expect(menu(type(createState(), "(@a")).active).toBe(true)
    expect(menu(type(createState(), "ali@a")).active).toBe(false)
    expect(menu(type(createState(), "ali@örnek.com")).active).toBe(false)
  })

  it("does not open in code", () => {
    const block = schema.node("doc", null, [schema.node("codeBlock")])
    expect(menu(type(createState(block), "@a")).active).toBe(false)

    const inline = schema.node("doc", null, [
      schema.node("paragraph", null, [schema.text("x", [schema.marks.code.create()])]),
    ])
    let state = createState(inline)
    state = state.apply(state.tr.setSelection(TextSelection.atEnd(state.doc)))
    state = state.apply(state.tr.insertText(" @a"))
    expect(state.doc.firstChild?.lastChild?.marks.map((m) => m.type.name)).toEqual(["code"])
    expect(menu(state).active).toBe(false)
  })

  it("closes when nothing matches and opens again when something does", () => {
    let state = type(createState(), "@zzq")
    expect(menu(state).active).toBe(false)
    state = backspace(state, 3)
    expect(menu(state)).toMatchObject({ active: true, query: "" })
  })

  it("stays closed for a space right after @", () => {
    expect(menu(type(createState(), "@ ev")).active).toBe(false)
  })

  it("stays closed after Escape until that @ is gone", () => {
    let state = type(createState(), "@al")
    const from = menu(state).range.from
    state = state.apply(dismissMentionTransaction(state, from))
    expect(menu(state).active).toBe(false)
    expect(state.doc.textContent).toBe("@al")

    state = type(state, "i")
    expect(menu(state).active).toBe(false)

    state = backspace(state, 4)
    state = type(state, "@")
    expect(menu(state).active).toBe(true)
  })

  it("limits an @ typed by a slash entry to its group", () => {
    let state = createState()
    state = state.apply(startScopedMention(state.tr, "person"))
    expect(state.doc.textContent).toBe("@")
    expect(menu(state).active).toBe(true)
    expect(mentionScopeAt(state, menu(state).range.from)).toBe("person")

    // "yar" matches a date, which a people-only menu does not offer.
    state = type(state, "yar")
    expect(menu(state).active).toBe(false)

    // A new @ typed by hand offers everything again.
    state = backspace(state, 4)
    state = type(state, "@")
    expect(mentionScopeAt(state, menu(state).range.from)).toBe("all")
  })
})

describe("MentionSource", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  function setup(overrides: Partial<MentionFetchers> = {}, pageId: string | null = "page-0") {
    const fetchers = {
      people: vi.fn(async () => PEOPLE),
      searchPages: vi.fn(async (query: string) => [page("p1", `Plan ${query}`)]),
      recentPages: vi.fn(async () => [page("p2", "Son")]),
      ...overrides,
    }
    const onError = vi.fn()
    let now = 0
    let currentPage = pageId
    const source = new MentionSource({
      fetchers,
      getPageId: () => currentPage,
      onError,
      now: () => now,
    })
    return {
      source,
      fetchers,
      onError,
      advance: (ms: number) => {
        now += ms
      },
      openPage: (id: string | null) => {
        currentPage = id
      },
    }
  }

  it("loads the people of the open page once while they are fresh", async () => {
    const { source, fetchers, advance, openPage } = setup()
    source.begin()
    await vi.runAllTimersAsync()
    expect(source.getSnapshot().people).toMatchObject({ status: "done", people: PEOPLE })

    source.begin()
    expect(fetchers.people).toHaveBeenCalledTimes(1)

    advance(61_000)
    source.begin()
    expect(fetchers.people).toHaveBeenCalledTimes(2)

    openPage("page-9")
    source.begin()
    expect(fetchers.people).toHaveBeenLastCalledWith("page-9", expect.anything())
  })

  it("has nobody to offer when the editor shows no page", () => {
    const { source, fetchers } = setup({}, null)
    source.begin()
    expect(fetchers.people).not.toHaveBeenCalled()
    expect(source.getSnapshot().people).toMatchObject({ status: "done", people: [] })
  })

  it("sends one search after typing pauses", async () => {
    const { source, fetchers } = setup()
    source.searchPages("p")
    source.searchPages("pl")
    source.searchPages("pla")
    await vi.runAllTimersAsync()
    expect(fetchers.searchPages).toHaveBeenCalledTimes(1)
    expect(fetchers.searchPages).toHaveBeenCalledWith("pla", expect.anything())
    expect(source.getSnapshot().pages.get("pla")).toMatchObject({ status: "done", complete: true })
  })

  it("answers longer queries from a complete search without asking again", async () => {
    const { source, fetchers } = setup()
    source.searchPages("pla")
    await vi.runAllTimersAsync()
    source.searchPages("plan b")
    await vi.runAllTimersAsync()
    expect(fetchers.searchPages).toHaveBeenCalledTimes(1)
  })

  it("asks again when the shorter search hit the result limit", async () => {
    const full = Array.from({ length: 20 }, (_, i) => page(`p${i}`, `Plan ${i}`))
    const { source, fetchers } = setup({ searchPages: vi.fn(async () => full) })
    source.searchPages("p")
    await vi.runAllTimersAsync()
    expect(source.getSnapshot().pages.get("p")).toMatchObject({ complete: false })
    source.searchPages("pl")
    await vi.runAllTimersAsync()
    expect(fetchers.searchPages).toHaveBeenCalledTimes(2)
  })

  it("loads the recent pages for an empty query", async () => {
    const { source, fetchers } = setup()
    source.searchPages("  ")
    await vi.runAllTimersAsync()
    expect(fetchers.recentPages).toHaveBeenCalledTimes(1)
    expect(source.getSnapshot().pages.get("")).toMatchObject({ status: "done" })
  })

  it("reports a failed search and tries again when the menu next opens", async () => {
    const searchPages = vi.fn(async () => {
      throw new Error("offline")
    })
    const { source, onError } = setup({ searchPages })
    source.searchPages("plan")
    await vi.runAllTimersAsync()
    expect(source.getSnapshot().pages.get("plan")).toEqual({ status: "failed" })
    expect(onError).toHaveBeenCalledWith("pages", expect.any(Error))

    source.searchPages("plan")
    await vi.runAllTimersAsync()
    expect(searchPages).toHaveBeenCalledTimes(1)

    source.begin()
    source.searchPages("plan")
    await vi.runAllTimersAsync()
    expect(searchPages).toHaveBeenCalledTimes(2)
  })

  it("tells listeners about changes and stops on dispose", async () => {
    const { source, fetchers } = setup()
    const listener = vi.fn()
    source.subscribe(listener)
    source.searchPages("plan")
    await vi.runAllTimersAsync()
    expect(listener).toHaveBeenCalled()

    listener.mockClear()
    source.searchPages("başka")
    source.dispose()
    await vi.runAllTimersAsync()
    expect(fetchers.searchPages).toHaveBeenCalledTimes(1)
    expect(listener).not.toHaveBeenCalled()
  })
})
