import type { Editor, JSONContent, Range } from "@tiptap/core"
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state"
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion"
import { MENTION_NODE, suggestDates, todayIso, type IsoDate } from "@/lib/date-mention"
import { displayTitle } from "@/lib/page-title"
import { foldForSearch } from "@/lib/text-fold"
import { searchSlashItems, type TextRange } from "./slash-search"

// ---------------------------------------------------------------------------
// What the "@" menu offers

/** Which groups the menu shows: all, or only pages or people (slash entries). */
export type MentionScope = "all" | "page" | "person"

export interface MentionPerson {
  id: string
  name: string
}

export interface MentionPage {
  id: string
  title: string
  icon: string | null
}

/** What the menu asks the editor to insert. */
export type MentionChoice =
  | { kind: "date"; date: IsoDate }
  | { kind: "person"; person: MentionPerson }
  | { kind: "page"; page: MentionPage }

export type MentionGroup = "Tarih" | "Kişiler" | "Sayfalar"

export interface MentionRow {
  key: string
  choice: MentionChoice
  title: string
  /** Second line; empty for none. */
  detail: string
  /** Characters of the title that matched the query. */
  range?: TextRange
}

export interface MentionSection {
  group: MentionGroup
  rows: MentionRow[]
  /** More results may still arrive. */
  loading: boolean
}

/** Page results for one query: a search, or the recent pages for "". */
export type PageResults =
  | { status: "loading" }
  | {
      status: "done"
      pages: MentionPage[]
      /** Every page that matches was returned (the result limit was not hit). */
      complete: boolean
      at: number
    }
  | { status: "failed" }

export type PeopleState =
  | { status: "idle" }
  | { status: "loading"; pageId: string }
  | { status: "done"; pageId: string | null; people: MentionPerson[]; at: number }
  | { status: "failed"; pageId: string }

export interface MentionSnapshot {
  /** The page the editor showed when the menu last opened. */
  pageId: string | null
  people: PeopleState
  /** Page results by folded query; "" holds the recent pages. */
  pages: ReadonlyMap<string, PageResults>
}

const MAX_PEOPLE = 5
const MAX_PAGES = 6
/** Results per request of /api/search (MAX_RESULTS there). */
export const SEARCH_RESULT_LIMIT = 20
/** Longer text after "@" is a sentence, not a search. */
const MAX_QUERY_LENGTH = 40
const MAX_QUERY_WORDS = 4

/** The key a query's page results are kept under. */
export function pageQueryKey(query: string): string {
  return foldForSearch(query.trim())
}

/**
 * The longest finished search whose query is part of `key`. Every page whose
 * title contains `key` also contains that shorter query, so when that search
 * was complete it already holds every possible match.
 */
function bestSuperset(
  pages: ReadonlyMap<string, PageResults>,
  key: string,
  completeOnly: boolean
): Extract<PageResults, { status: "done" }> | null {
  let best: Extract<PageResults, { status: "done" }> | null = null
  let bestLength = -1
  for (const [known, entry] of pages) {
    // "" holds the recent pages, not a search.
    if (!known || entry.status !== "done" || !key.includes(known)) continue
    if (completeOnly && !entry.complete) continue
    if (known.length > bestLength) {
      best = entry
      bestLength = known.length
    }
  }
  return best
}

/**
 * Candidate pages for a query (not yet filtered by title) and whether a
 * request for it is still outstanding. While a query waits for its own
 * search, the results of a shorter one stand in.
 */
export function knownPages(
  pages: ReadonlyMap<string, PageResults>,
  query: string
): { pages: MentionPage[]; loading: boolean } {
  const key = pageQueryKey(query)
  const exact = pages.get(key)
  if (exact?.status === "done") return { pages: exact.pages, loading: false }
  if (exact?.status === "failed") return { pages: [], loading: false }
  if (!key) return { pages: [], loading: true }

  const complete = bestSuperset(pages, key, true)
  if (complete) return { pages: complete.pages, loading: false }
  return { pages: bestSuperset(pages, key, false)?.pages ?? [], loading: true }
}

function knownPeople(snapshot: MentionSnapshot): { people: MentionPerson[]; loading: boolean } {
  const { people } = snapshot
  switch (people.status) {
    case "done":
      return { people: people.people, loading: false }
    case "failed":
      return { people: [], loading: false }
    default:
      // "idle" counts as loading: the menu asks for the people when it opens.
      return { people: [], loading: true }
  }
}

export interface MentionQuery {
  query: string
  scope: MentionScope
  snapshot: MentionSnapshot
  today: IsoDate
}

/** The menu's groups for what was typed after "@", in display order. */
export function buildMentionSections({ query, scope, snapshot, today }: MentionQuery): MentionSection[] {
  const sections: MentionSection[] = []

  if (scope === "all") {
    const rows = suggestDates(query, today).map(
      (s): MentionRow => ({
        key: `date:${s.date}`,
        choice: { kind: "date", date: s.date },
        title: s.title,
        detail: s.detail,
      })
    )
    if (rows.length > 0) sections.push({ group: "Tarih", rows, loading: false })
  }

  if (scope !== "page") {
    const { people, loading } = knownPeople(snapshot)
    const rows = searchSlashItems(
      people.map((person) => ({ title: person.name, description: "", keywords: [], person })),
      query
    )
      .slice(0, MAX_PEOPLE)
      .map(
        (hit): MentionRow => ({
          key: `person:${hit.item.person.id}`,
          choice: { kind: "person", person: hit.item.person },
          title: hit.item.person.name,
          detail: "",
          range: hit.field === "title" ? hit.range : undefined,
        })
      )
    if (rows.length > 0 || loading) sections.push({ group: "Kişiler", rows, loading })
  }

  if (scope !== "person") {
    const known = knownPages(snapshot.pages, query)
    const rows = searchSlashItems(
      known.pages
        // Mentioning the page itself would only link to where the reader is.
        .filter((page) => page.id !== snapshot.pageId)
        .map((page) => ({ title: displayTitle(page.title), description: "", keywords: [], page })),
      query
    )
      .slice(0, MAX_PAGES)
      .map(
        (hit): MentionRow => ({
          key: `page:${hit.item.page.id}`,
          choice: { kind: "page", page: hit.item.page },
          title: hit.item.title,
          detail: "",
          range: hit.field === "title" ? hit.range : undefined,
        })
      )
    if (rows.length > 0 || known.loading) {
      sections.push({ group: "Sayfalar", rows, loading: known.loading })
    }
  }

  return sections
}

/**
 * Whether the menu should be open for the text after "@": something matches
 * or may still match. Text that starts with a space, or reads like a
 * sentence, keeps it closed so "@" can be typed freely.
 */
export function shouldShowMention(input: MentionQuery): boolean {
  const { query } = input
  if (query.length > MAX_QUERY_LENGTH || /^\s/.test(query)) return false
  if (query.trim().split(/\s+/).length > MAX_QUERY_WORDS) return false
  return buildMentionSections(input).some((s) => s.rows.length > 0 || s.loading)
}

// ---------------------------------------------------------------------------
// Where the people and pages come from

export interface MentionFetchers {
  /** Owner and collaborators of a page: GET /api/documents/[id]/people. */
  people: (pageId: string, signal: AbortSignal) => Promise<MentionPerson[]>
  /** Raw rows of GET /api/search (title or content matches). */
  searchPages: (query: string, signal: AbortSignal) => Promise<MentionPage[]>
  /** GET /api/documents?recent=true, shown before anything is typed. */
  recentPages: (signal: AbortSignal) => Promise<MentionPage[]>
}

export interface MentionSourceOptions {
  fetchers: MentionFetchers
  /** The page the editor shows (its people are offered). */
  getPageId: () => string | null
  onError?: (what: "people" | "pages", error: unknown) => void
  /** Pause after the last key before a search is sent. */
  debounceMs?: number
  /** Results older than this are asked for again when the menu next opens. */
  maxAgeMs?: number
  now?: () => number
}

/** The part of MentionSource the plugins and the menu use. */
export interface MentionDataSource {
  getSnapshot: () => MentionSnapshot
  subscribe: (listener: () => void) => () => void
  dispose: () => void
}

/**
 * Loads and caches what the "@" menu offers for one editor. Listeners are
 * told about every change; the snapshot is replaced, never mutated, so it
 * works with useSyncExternalStore.
 */
export class MentionSource implements MentionDataSource {
  private state: MentionSnapshot = { pageId: null, people: { status: "idle" }, pages: new Map() }
  private readonly listeners = new Set<() => void>()
  private readonly requests = new Set<AbortController>()
  private searchTimer: ReturnType<typeof setTimeout> | null = null
  private readonly debounceMs: number
  private readonly maxAgeMs: number
  private readonly now: () => number

  constructor(private readonly options: MentionSourceOptions) {
    this.debounceMs = options.debounceMs ?? 200
    this.maxAgeMs = options.maxAgeMs ?? 60_000
    this.now = options.now ?? Date.now
  }

  getSnapshot = (): MentionSnapshot => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private update(next: Partial<MentionSnapshot>): void {
    this.state = { ...this.state, ...next }
    this.listeners.forEach((listener) => listener())
  }

  private setPages(key: string, results: PageResults | null): void {
    const pages = new Map(this.state.pages)
    if (results) pages.set(key, results)
    else pages.delete(key)
    this.update({ pages })
  }

  private track<T>(run: (signal: AbortSignal) => Promise<T>): {
    promise: Promise<T>
    controller: AbortController
  } {
    const controller = new AbortController()
    this.requests.add(controller)
    const promise = run(controller.signal).finally(() => this.requests.delete(controller))
    return { promise, controller }
  }

  /**
   * Called when the menu opens: follows the page the editor shows, drops
   * results that are old or failed, and loads the page's people if needed.
   */
  begin(): void {
    const now = this.now()
    const pageId = this.options.getPageId()
    const pages = new Map(
      [...this.state.pages].filter(
        ([, entry]) =>
          entry.status === "loading" || (entry.status === "done" && now - entry.at < this.maxAgeMs)
      )
    )

    const { people } = this.state
    const current =
      (people.status === "done" && people.pageId === pageId && now - people.at < this.maxAgeMs) ||
      (people.status === "loading" && people.pageId === pageId)

    this.update({ pageId, pages, people: current ? people : { status: "idle" } })
    if (!current) this.loadPeople(pageId)
  }

  private loadPeople(pageId: string | null): void {
    if (!pageId) {
      this.update({ people: { status: "done", pageId: null, people: [], at: this.now() } })
      return
    }
    this.update({ people: { status: "loading", pageId } })
    const { promise, controller } = this.track((signal) =>
      this.options.fetchers.people(pageId, signal)
    )
    promise.then(
      (people) => {
        if (controller.signal.aborted || this.state.pageId !== pageId) return
        this.update({ people: { status: "done", pageId, people, at: this.now() } })
      },
      (error: unknown) => {
        if (controller.signal.aborted || this.state.pageId !== pageId) return
        this.update({ people: { status: "failed", pageId } })
        this.options.onError?.("people", error)
      }
    )
  }

  /**
   * Asks for the pages that match a query, after a short pause in typing.
   * Nothing is sent when the answer is already known, also from a complete
   * search for a shorter query; an empty query loads the recent pages.
   */
  searchPages(query: string): void {
    const key = pageQueryKey(query)
    if (this.state.pages.has(key)) return
    if (key && bestSuperset(this.state.pages, key, true)) return

    if (this.searchTimer) clearTimeout(this.searchTimer)
    this.searchTimer = setTimeout(
      () => {
        this.searchTimer = null
        this.runSearch(key, query.trim())
      },
      key ? this.debounceMs : 0
    )
  }

  private runSearch(key: string, query: string): void {
    if (this.state.pages.has(key)) return
    this.setPages(key, { status: "loading" })

    const { fetchers } = this.options
    const { promise, controller } = this.track(async (signal) => {
      if (!key) return { pages: await fetchers.recentPages(signal), complete: true }
      const pages = await fetchers.searchPages(query, signal)
      return { pages, complete: pages.length < SEARCH_RESULT_LIMIT }
    })
    // Earlier searches are not cancelled: their answers are kept under their
    // own query and often answer the longer one too.
    promise.then(
      ({ pages, complete }) => {
        if (controller.signal.aborted) return
        this.setPages(key, { status: "done", pages, complete, at: this.now() })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        this.setPages(key, { status: "failed" })
        this.options.onError?.("pages", error)
      }
    )
  }

  dispose(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer)
    this.searchTimer = null
    this.requests.forEach((controller) => controller.abort())
    this.requests.clear()
    this.listeners.clear()
  }
}

// ---------------------------------------------------------------------------
// Editor plugins

export const MENTION_KEY = new PluginKey("mentionSuggestion")

interface MentionMarks {
  /** Position of an "@" whose menu was closed with Escape. */
  dismissed: number | null
  /** An "@" typed by a slash entry, with the groups its menu shows. */
  scoped: { pos: number; scope: MentionScope } | null
}

type MentionMeta =
  | { dismiss: number }
  | { scope: MentionScope; pos: number }
  // Re-evaluates the open menu after new results arrived.
  | { refresh: true }

const MENTION_STATE_KEY = new PluginKey<MentionMarks>("mentionState")
const NO_MARKS: MentionMarks = { dismissed: null, scoped: null }

/** Follows the "@" at `pos` through a change; null once it is gone. */
function followAt(tr: Transaction, pos: number | null): number | null {
  if (pos === null || !tr.docChanged) return pos
  const mapped = tr.mapping.mapResult(pos)
  if (mapped.deletedAfter) return null
  if (mapped.pos + 1 > tr.doc.content.size) return null
  return tr.doc.textBetween(mapped.pos, mapped.pos + 1) === "@" ? mapped.pos : null
}

function mentionStatePlugin(): Plugin<MentionMarks> {
  return new Plugin<MentionMarks>({
    key: MENTION_STATE_KEY,
    state: {
      init: () => NO_MARKS,
      apply(tr, value) {
        const meta = tr.getMeta(MENTION_STATE_KEY) as MentionMeta | undefined
        let dismissed = followAt(tr, value.dismissed)
        const scopedPos = followAt(tr, value.scoped?.pos ?? null)
        let scoped = value.scoped && scopedPos !== null ? { ...value.scoped, pos: scopedPos } : null

        if (meta && "dismiss" in meta) dismissed = meta.dismiss
        if (meta && "scope" in meta) scoped = { pos: meta.pos, scope: meta.scope }

        const same =
          dismissed === value.dismissed &&
          scoped?.pos === value.scoped?.pos &&
          scoped?.scope === value.scoped?.scope
        return same ? value : { dismissed, scoped }
      },
    },
  })
}

/** The groups the menu of the "@" at `pos` shows. */
export function mentionScopeAt(state: EditorState, pos: number): MentionScope {
  const marks = MENTION_STATE_KEY.getState(state)
  return marks?.scoped?.pos === pos ? marks.scoped.scope : "all"
}

/** Closes the menu and keeps the typed text; that "@" stays closed. */
export function dismissMentionTransaction(state: EditorState, atPos: number): Transaction {
  return state.tr.setMeta(MENTION_STATE_KEY, { dismiss: atPos }).setMeta(MENTION_KEY, { exit: true })
}

/** Types "@" at the cursor and limits its menu to one group. */
export function startScopedMention(tr: Transaction, scope: MentionScope): Transaction {
  const pos = tr.selection.from
  return tr.insertText("@").setMeta(MENTION_STATE_KEY, { pos, scope })
}

/**
 * Removes the typed slash text and types "@" in its place, so the mention
 * menu opens limited to pages or people.
 */
export function openMentionMenu(editor: Editor, range: Range, scope: MentionScope): void {
  editor
    .chain()
    .focus()
    .deleteRange(range)
    .command(({ tr }) => {
      startScopedMention(tr, scope)
      return true
    })
    .run()
}

/** The node a choice inserts. */
export function mentionContent(choice: MentionChoice): JSONContent {
  switch (choice.kind) {
    case "date":
      return { type: MENTION_NODE.date, attrs: { date: choice.date } }
    case "person":
      return {
        type: MENTION_NODE.person,
        attrs: { userId: choice.person.id, name: choice.person.name },
      }
    case "page":
      return {
        type: MENTION_NODE.page,
        attrs: { pageId: choice.page.id, title: choice.page.title },
      }
  }
}

/** Replaces the typed "@text" with the mention and a space after it. */
export function insertMention(editor: Editor, range: Range, choice: MentionChoice): void {
  // A space that already follows is reused rather than doubled.
  const after = editor.state.doc.resolve(range.to).nodeAfter
  const to = after?.isText && after.text?.startsWith(" ") ? range.to + 1 : range.to
  editor
    .chain()
    .focus()
    .insertContentAt({ from: range.from, to }, [mentionContent(choice), { type: "text", text: " " }])
    .run()
}

// Letters, digits and "_": an "@" right after one is part of a word or an
// e-mail address.
const WORD_CHAR = /[\p{L}\p{N}_]/u

/** The query and scope of the "@" at `range`, or null when its menu must not open. */
function mentionAt(state: EditorState, range: Range): { query: string; scope: MentionScope } | null {
  const $from = state.doc.resolve(range.from)
  if ($from.parent.type.spec.code) return null
  if (state.doc.nodeAt(range.from)?.marks.some((mark) => mark.type.spec.code)) return null

  const offset = $from.parentOffset
  const before = offset > 0 ? $from.parent.textBetween(offset - 1, offset, undefined, "\ufffc") : ""
  if (WORD_CHAR.test(before)) return null
  if (MENTION_STATE_KEY.getState(state)?.dismissed === range.from) return null

  return {
    query: state.doc.textBetween(range.from + 1, range.to),
    scope: mentionScopeAt(state, range.from),
  }
}

/**
 * Re-checks the open menu whenever the source changes, so it closes as soon
 * as a search comes back empty. Deferred to a microtask: a source change can
 * be reported while the editor is still applying a transaction.
 */
function refreshPlugin(source: MentionDataSource): Plugin {
  return new Plugin({
    view(view) {
      let queued = false
      const unsubscribe = source.subscribe(() => {
        if (queued) return
        queued = true
        queueMicrotask(() => {
          queued = false
          if (view.isDestroyed || !MENTION_KEY.getState(view.state)?.active) return
          view.dispatch(
            view.state.tr
              .setMeta(MENTION_STATE_KEY, { refresh: true })
              .setMeta("addToHistory", false)
          )
        })
      })
      return {
        destroy: () => {
          unsubscribe()
          source.dispose()
        },
      }
    },
  })
}

export type MentionRender = SuggestionOptions<MentionChoice, MentionChoice>["render"]

/**
 * The plugins behind the "@" menu. It opens on "@" at the start of a line or
 * after anything but a letter or digit (so e-mail addresses stay text), never
 * in code. It stays open while something matches or may still match (the
 * text after "@" may contain spaces: "21 aralık", "Ayşe Yılmaz"); otherwise
 * every key reaches the editor.
 */
export function createMentionPlugins({
  editor,
  source,
  render,
  today = todayIso,
}: {
  editor: Editor
  source: MentionDataSource
  render: MentionRender
  today?: () => IsoDate
}): Plugin[] {
  return [
    // Listed before the suggestion plugin: its state is read while the
    // suggestion state of the same transaction is computed.
    mentionStatePlugin(),
    Suggestion<MentionChoice, MentionChoice>({
      editor,
      pluginKey: MENTION_KEY,
      char: "@",
      allowSpaces: true,
      // The character before "@" is checked in `allow` instead.
      allowedPrefixes: null,
      decorationClass: "mention-query",
      allow: ({ state, range }) => {
        const at = mentionAt(state, range)
        return (
          at !== null &&
          shouldShowMention({ ...at, snapshot: source.getSnapshot(), today: today() })
        )
      },
      command: ({ editor, range, props }) => insertMention(editor, range, props),
      render,
    }),
    refreshPlugin(source),
  ]
}
