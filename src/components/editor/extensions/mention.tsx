"use client"

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react"
import { Node, type Editor, type Range } from "@tiptap/core"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"
import { NodeSelection } from "@tiptap/pm/state"
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import { CalendarDays, FileX, Trash2 } from "lucide-react"
import { PageIcon } from "@/components/page-icon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover } from "@/components/ui/popover"
import {
  MENTION_NODE,
  addDays,
  describeDate,
  formatDateLabel,
  formatLongDate,
  isIsoDate,
  mentionText,
  todayIso,
  type IsoDate,
} from "@/lib/date-mention"
import { displayTitle } from "@/lib/page-title"
import { reportUnauthorized } from "@/lib/session-check"
import { useSidebar } from "@/stores/use-sidebar"
import { useEditable } from "./use-editable"

// Ahead of the Link mark's "a[href]" rule, which would otherwise turn a
// pasted page mention into linked text.
const PARSE_PRIORITY = 100
// Page and user ids are cuids. Anything else is not linked to.
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const MAX_NAME_LENGTH = 100
const INVALID_DATE = "Geçersiz tarih"
const UNAVAILABLE_PAGE = "Bu sayfaya erişilemiyor."
// Shown instead of the stored title of a page the reader cannot open: that
// title was written by someone who could, and is not this reader's to see.
const UNAVAILABLE_PAGE_LABEL = "Erişilemeyen Sayfa"

function validId(value: unknown): string | null {
  return typeof value === "string" && ID_PATTERN.test(value) ? value : null
}

function validName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const name = value.trim()
  return name && name.length <= MAX_NAME_LENGTH ? name : null
}

/** Plain text of a mention node, for renderText. */
function nodeText(node: ProseMirrorNode): string {
  return mentionText({ type: node.type.name, attrs: node.attrs }) ?? ""
}

// ---------------------------------------------------------------------------
// Date mention

interface PickerChannel {
  /** Position of the date mention whose picker should open. */
  pos: number | null
  listeners: Set<() => void>
}

const pickerChannels = new WeakMap<Editor, PickerChannel>()

function pickerChannel(editor: Editor): PickerChannel {
  let channel = pickerChannels.get(editor)
  if (!channel) {
    channel = { pos: null, listeners: new Set() }
    pickerChannels.set(editor, channel)
  }
  return channel
}

// A request that no view picked up is dropped after this long, so it cannot
// open a picker much later.
const PICKER_REQUEST_MS = 1000

/**
 * Opens the picker of the date mention at `pos`. Works right after the node
 * was inserted, before its view exists: the view checks on mount.
 */
export function requestDatePicker(editor: Editor, pos: number): void {
  const channel = pickerChannel(editor)
  channel.pos = pos
  channel.listeners.forEach((listener) => listener())
  setTimeout(() => {
    if (channel.pos === pos) channel.pos = null
  }, PICKER_REQUEST_MS)
}

function usePickerRequest(editor: Editor, getPos: () => number | undefined, open: () => void) {
  useEffect(() => {
    const channel = pickerChannel(editor)
    const check = () => {
      if (channel.pos === null || channel.pos !== getPos()) return
      channel.pos = null
      open()
    }
    check()
    channel.listeners.add(check)
    return () => {
      channel.listeners.delete(check)
    }
  }, [editor, getPos, open])
}

/**
 * Puts a date mention where the typed slash text was, followed by a space,
 * and opens its picker.
 */
export function insertDateMention(editor: Editor, range: Range, date: IsoDate = todayIso()): void {
  const inserted = editor
    .chain()
    .focus()
    .insertContentAt(range, [
      { type: MENTION_NODE.date, attrs: { date } },
      { type: "text", text: " " },
    ])
    .run()
  if (inserted) requestDatePicker(editor, range.from)
}

interface DatePickerProps {
  anchor: React.RefObject<HTMLElement | null>
  date: IsoDate | null
  today: IsoDate
  onPick: (date: IsoDate) => void
  onRemove: () => void
  /** `toText` is true when the user finished with a key or a button. */
  onClose: (toText: boolean) => void
}

function DatePicker({ anchor, date, today, onPick, onRemove, onClose }: DatePickerProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  // Set by Escape just before the popover closes itself.
  const closingByKey = useRef(false)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const choose = (picked: IsoDate) => {
    onPick(picked)
    onClose(true)
  }

  return (
    <Popover
      anchor={anchor}
      onClose={() => onClose(closingByKey.current)}
      role="dialog"
      label="Tarihi Değiştir"
      className="w-64 p-3"
    >
      <div
        className="flex flex-col gap-2"
        onKeyDownCapture={(e) => {
          if (e.key === "Escape") closingByKey.current = true
        }}
      >
        <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
          Tarih
        </label>
        <Input
          ref={inputRef}
          id={inputId}
          type="date"
          value={date ?? ""}
          min="1000-01-01"
          max="9999-12-31"
          onChange={(e) => {
            // A half-typed date reads as "", which is not a change.
            if (isIsoDate(e.target.value)) onPick(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            e.preventDefault()
            onClose(true)
          }}
          className="cursor-pointer"
        />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => choose(today)}>
            Bugün
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="cursor-pointer"
            onClick={() => choose(addDays(today, 1))}
          >
            Yarın
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={Trash2}
            className="ml-auto cursor-pointer text-danger"
            onClick={onRemove}
          >
            Kaldır
          </Button>
        </div>
      </div>
    </Popover>
  )
}

function DateMentionView({ node, editor, getPos, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const editable = useEditable(editor)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const openPicker = useCallback(() => setOpen(true), [])
  usePickerRequest(editor, getPos, openPicker)

  const date: IsoDate | null = isIsoDate(node.attrs.date) ? node.attrs.date : null
  const today = todayIso()
  const description = date ? describeDate(date, today) : null
  const label = date ? formatDateLabel(date, today) : INVALID_DATE

  // Puts the caret back into the text: after the date, or where it was.
  const returnToText = (pos: number | undefined, removed: boolean) => {
    const target = typeof pos === "number" ? (removed ? pos : pos + node.nodeSize) : null
    // After the popover has handed the focus back to its anchor.
    requestAnimationFrame(() => {
      if (editor.isDestroyed) return
      if (target === null) {
        editor.commands.focus()
        return
      }
      editor
        .chain()
        .focus()
        .setTextSelection(Math.min(target, editor.state.doc.content.size))
        .run()
    })
  }

  const content = (
    <>
      <CalendarDays className="mention-icon" aria-hidden="true" />
      {label}
    </>
  )

  return (
    <NodeViewWrapper as="span" className="mention mention-date" data-type="date-mention">
      {editable ? (
        <button
          ref={buttonRef}
          type="button"
          // The editor keeps the keyboard; Enter on a selected date opens it.
          tabIndex={-1}
          className="mention-date-button cursor-pointer"
          title={description?.full}
          aria-label={description ? `Tarih: ${description.full}` : INVALID_DATE}
          aria-haspopup="dialog"
          aria-expanded={open}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen((value) => !value)}
        >
          {content}
        </button>
      ) : (
        <time dateTime={date ?? undefined} title={description?.full}>
          {content}
        </time>
      )}
      {open && editable && (
        <DatePicker
          anchor={buttonRef}
          date={date}
          today={today}
          onPick={(picked) => {
            if (editor.isEditable) updateAttributes({ date: picked })
          }}
          onRemove={() => {
            const pos = getPos()
            setOpen(false)
            if (editor.isEditable) deleteNode()
            returnToText(pos, true)
          }}
          onClose={(toText) => {
            setOpen(false)
            if (toText) returnToText(getPos(), false)
          }}
        />
      )}
    </NodeViewWrapper>
  )
}

/** Tarih: an inline calendar day, stored as "YYYY-MM-DD". */
export const DateMention = Node.create({
  name: MENTION_NODE.date,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      date: {
        default: null,
        parseHTML: (element) => {
          const value = element.getAttribute("datetime")
          return isIsoDate(value) ? value : null
        },
        // Written by renderHTML below.
        renderHTML: () => ({}),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'time[data-type="date-mention"]',
        priority: PARSE_PRIORITY,
        // Without a valid date the element is read as its text.
        getAttrs: (element) => (isIsoDate(element.getAttribute("datetime")) ? null : false),
      },
    ]
  },

  renderHTML({ node }) {
    const date = node.attrs.date
    if (!isIsoDate(date)) {
      return ["span", { "data-type": "date-mention", class: "mention mention-date" }, INVALID_DATE]
    }
    // Exports stay correct on any day, so they show the date, never "Yarın".
    return [
      "time",
      {
        "data-type": "date-mention",
        datetime: date,
        title: describeDate(date, date).full,
        class: "mention mention-date",
      },
      formatLongDate(date),
    ]
  },

  renderText({ node }) {
    return nodeText(node)
  },

  addKeyboardShortcuts() {
    return {
      // Enter on a selected date opens its picker instead of replacing it.
      Enter: ({ editor }) => {
        const { selection } = editor.state
        if (
          !editor.isEditable ||
          !(selection instanceof NodeSelection) ||
          selection.node.type.name !== this.name
        ) {
          return false
        }
        requestDatePicker(editor, selection.from)
        return true
      },
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(DateMentionView)
  },
})

// ---------------------------------------------------------------------------
// Page titles: one batched lookup for every page mention on screen

export interface PageTitle {
  id: string
  title: string
  icon: string | null
}

/** What is known about a mentioned page. "missing": not readable, deleted or in the trash. */
export type PageTitleState =
  | { kind: "found"; title: string; icon: string | null; at: number }
  | { kind: "missing"; at: number }

/** Ids per request; the route accepts at most this many. */
export const TITLES_PER_REQUEST = 100

export interface PageTitleLoaderOptions {
  /** Returns the readable pages among `ids`, or null when the request failed. */
  fetchTitles: (ids: string[]) => Promise<PageTitle[] | null>
  /** Runs the batched request; by default on the next task. */
  schedule?: (run: () => void) => void
  /** A page shown again after this long is asked for again. */
  maxAgeMs?: number
  now?: () => number
}

export interface PageTitleLoader {
  get: (id: string) => PageTitleState | undefined
  subscribe: (listener: () => void) => () => void
  /** A mention shows this page; returns the function to call when it stops. */
  watch: (id: string) => () => void
  /** Asks again for every page on screen, once per refresh key. */
  refresh: (key: number) => void
}

/**
 * Collects the pages that mentions show and asks for their titles together:
 * every mention that appears in the same moment joins one request.
 */
export function createPageTitleLoader(options: PageTitleLoaderOptions): PageTitleLoader {
  const schedule = options.schedule ?? ((run: () => void) => setTimeout(run, 0))
  const maxAgeMs = options.maxAgeMs ?? 30_000
  const now = options.now ?? Date.now

  const known = new Map<string, PageTitleState>()
  const watched = new Map<string, number>()
  const queued = new Set<string>()
  const inFlight = new Set<string>()
  const listeners = new Set<() => void>()
  let scheduled = false
  let lastRefreshKey: number | null = null

  const load = async (ids: string[]) => {
    let pages: PageTitle[] | null = null
    try {
      pages = await options.fetchTitles(ids)
    } catch (error) {
      console.error("Failed to load page titles:", error)
    }
    ids.forEach((id) => inFlight.delete(id))
    // A failed request keeps what was known; the stored titles stay on screen.
    if (!pages) return
    const found = new Map(pages.map((page) => [page.id, page]))
    const at = now()
    for (const id of ids) {
      const page = found.get(id)
      known.set(
        id,
        page ? { kind: "found", title: page.title, icon: page.icon, at } : { kind: "missing", at }
      )
    }
    listeners.forEach((listener) => listener())
  }

  const flush = () => {
    scheduled = false
    const ids = [...queued]
    queued.clear()
    ids.forEach((id) => inFlight.add(id))
    for (let start = 0; start < ids.length; start += TITLES_PER_REQUEST) {
      void load(ids.slice(start, start + TITLES_PER_REQUEST))
    }
  }

  const request = (id: string) => {
    if (queued.has(id) || inFlight.has(id)) return
    queued.add(id)
    if (!scheduled) {
      scheduled = true
      schedule(flush)
    }
  }

  return {
    get: (id) => known.get(id),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    watch: (id) => {
      watched.set(id, (watched.get(id) ?? 0) + 1)
      const entry = known.get(id)
      if (!entry || now() - entry.at > maxAgeMs) request(id)
      return () => {
        const count = (watched.get(id) ?? 1) - 1
        if (count > 0) watched.set(id, count)
        else watched.delete(id)
      }
    },
    refresh: (key) => {
      // The first key seen needs nothing: watch() already loaded the pages.
      if (lastRefreshKey === null || key === lastRefreshKey) {
        lastRefreshKey = key
        return
      }
      lastRefreshKey = key
      watched.forEach((_, id) => request(id))
    },
  }
}

function isPageTitle(value: unknown): value is PageTitle {
  if (!value || typeof value !== "object") return false
  const page = value as Record<string, unknown>
  return (
    typeof page.id === "string" &&
    typeof page.title === "string" &&
    (page.icon === null || typeof page.icon === "string")
  )
}

/** POST /api/documents/titles. Null when the request failed. */
export async function fetchPageTitles(ids: string[]): Promise<PageTitle[] | null> {
  try {
    const res = await fetch("/api/documents/titles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    })
    if (res.status === 401) {
      // The sign-in dialog takes over; the stored titles stay meanwhile.
      void reportUnauthorized()
      return null
    }
    if (!res.ok) throw new Error(`Page titles failed with status ${res.status}`)
    const data: unknown = await res.json()
    return Array.isArray(data) ? data.filter(isPageTitle) : null
  } catch (error) {
    console.error("Failed to load page titles:", error)
    return null
  }
}

const pageTitles = createPageTitleLoader({ fetchTitles: fetchPageTitles })

/**
 * The current title and icon of a mentioned page. Asked for again when the
 * sidebar refreshes (renames, moves to the trash) and when a page is shown
 * again after a while.
 */
function usePageTitle(pageId: string | null): PageTitleState | undefined {
  const refreshKey = useSidebar((s) => s.refreshKey)
  const state = useSyncExternalStore(
    pageTitles.subscribe,
    () => (pageId ? pageTitles.get(pageId) : undefined),
    () => undefined
  )

  useEffect(() => {
    if (pageId) return pageTitles.watch(pageId)
  }, [pageId])

  useEffect(() => {
    pageTitles.refresh(refreshKey)
  }, [refreshKey])

  return state
}

// ---------------------------------------------------------------------------
// Page mention

function PageMentionView({ node }: ReactNodeViewProps) {
  const pageId = validId(node.attrs.pageId)
  const storedTitle = typeof node.attrs.title === "string" ? node.attrs.title : ""
  const state = usePageTitle(pageId)
  // Follows a title while it is being typed on its own page.
  const titleOverride = useSidebar((s) => (pageId ? s.titleOverrides[pageId] : undefined))

  if (!pageId || state?.kind === "missing") {
    return (
      <NodeViewWrapper
        as="span"
        className="mention mention-page is-unavailable"
        data-type="page-mention"
        title={UNAVAILABLE_PAGE}
      >
        <FileX className="mention-icon" aria-hidden="true" />
        {UNAVAILABLE_PAGE_LABEL}
        <span className="sr-only"> ({UNAVAILABLE_PAGE})</span>
      </NodeViewWrapper>
    )
  }

  const found = state?.kind === "found" ? state : null
  const title = displayTitle(titleOverride ?? found?.title ?? storedTitle)

  return (
    <NodeViewWrapper as="span" className="mention mention-page" data-type="page-mention">
      <a
        href={`/documents/${pageId}`}
        // Handled by the editor's click handler: in-app navigation.
        data-page-navigate={pageId}
        className="mention-page-link"
        draggable={false}
      >
        <span className="mention-page-icon">
          <PageIcon icon={found?.icon ?? null} size={16} />
        </span>
        {title}
      </a>
    </NodeViewWrapper>
  )
}

/**
 * Sayfa Anma: an inline link to another page. The stored title is only the
 * fallback; the view shows the page's current title and icon.
 */
export const PageMention = Node.create({
  name: MENTION_NODE.page,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      pageId: {
        default: null,
        parseHTML: (element) => validId(element.getAttribute("data-page-id")),
        renderHTML: () => ({}),
      },
      title: {
        default: "",
        parseHTML: (element) => element.textContent?.trim() ?? "",
        renderHTML: () => ({}),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'a[data-type="page-mention"]',
        priority: PARSE_PRIORITY,
        getAttrs: (element) => (validId(element.getAttribute("data-page-id")) ? null : false),
      },
    ]
  },

  renderHTML({ node }) {
    const pageId = validId(node.attrs.pageId)
    if (!pageId) {
      return [
        "span",
        {
          "data-type": "page-mention",
          class: "mention mention-page is-unavailable",
          title: UNAVAILABLE_PAGE,
        },
        UNAVAILABLE_PAGE_LABEL,
      ]
    }
    const title = displayTitle(typeof node.attrs.title === "string" ? node.attrs.title : null)
    return [
      "a",
      {
        "data-type": "page-mention",
        "data-page-id": pageId,
        "data-page-navigate": pageId,
        href: `/documents/${pageId}`,
        class: "mention mention-page",
      },
      title,
    ]
  },

  renderText({ node }) {
    return nodeText(node)
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageMentionView)
  },
})

// ---------------------------------------------------------------------------
// Person mention

/**
 * Kişi Anma: "@Ad Soyad" for someone who can read the page. Display only:
 * nobody is notified. The name is the one the person had when mentioned.
 */
export const PersonMention = Node.create({
  name: MENTION_NODE.person,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      userId: {
        default: null,
        parseHTML: (element) => validId(element.getAttribute("data-user-id")),
        renderHTML: () => ({}),
      },
      name: {
        default: "",
        parseHTML: (element) => validName(element.textContent?.replace(/^@/, "")) ?? "",
        renderHTML: () => ({}),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-type="person-mention"]',
        priority: PARSE_PRIORITY,
        getAttrs: (element) =>
          validId(element.getAttribute("data-user-id")) &&
          validName(element.textContent?.replace(/^@/, ""))
            ? null
            : false,
      },
    ]
  },

  renderHTML({ node }) {
    const userId = validId(node.attrs.userId)
    return [
      "span",
      {
        "data-type": "person-mention",
        ...(userId ? { "data-user-id": userId } : {}),
        class: "mention mention-person",
      },
      nodeText(node),
    ]
  },

  renderText({ node }) {
    return nodeText(node)
  },
})

/** The three mention nodes, in the order they are registered. */
export const MentionNodes = [DateMention, PageMention, PersonMention]

// ---------------------------------------------------------------------------
// Export (HTML and PDF)

/** Styles of the mentions in the exported file, in the light theme. */
export const MENTION_EXPORT_STYLES = `
  /* Tarih ve Anma */
  .mention-date { white-space: nowrap; padding: 0 0.25em; border-radius: 4px;
    background: #f1f1ef; }
  a.mention-page { color: inherit; font-weight: 500; text-decoration: underline;
    text-decoration-color: #c7c6c2; text-underline-offset: 2px; }
  .mention-page.is-unavailable { color: #6f6e69; }
  .mention-person { color: #1a6ec0; font-weight: 500; white-space: nowrap; }
`

interface JsonNode {
  type?: unknown
  attrs?: Record<string, unknown> | null
  content?: unknown
}

const asNode = (value: unknown): JsonNode | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as JsonNode) : null

/** Ids of the pages that the document's page mentions point to. */
export function pageMentionIds(content: unknown): string[] {
  const ids = new Set<string>()
  const walk = (value: unknown) => {
    const node = asNode(value)
    if (!node) return
    const pageId = validId(node.attrs?.pageId)
    if (node.type === MENTION_NODE.page && pageId) ids.add(pageId)
    if (Array.isArray(node.content)) node.content.forEach(walk)
  }
  walk(content)
  return [...ids]
}

/**
 * Copy of the document whose page mentions carry the current titles. A page
 * listed in `unavailable` loses its link and its stored title; it is written
 * as "Erişilemeyen Sayfa".
 */
export function applyPageMentionTitles(
  content: unknown,
  titles: Map<string, PageTitle>,
  unavailable: Set<string>
): unknown {
  const visit = (value: unknown): unknown => {
    const node = asNode(value)
    if (!node) return value
    let next: JsonNode = node
    const pageId = validId(node.attrs?.pageId)
    if (node.type === MENTION_NODE.page && pageId) {
      const page = titles.get(pageId)
      if (page) next = { ...next, attrs: { ...node.attrs, title: page.title } }
      else if (unavailable.has(pageId)) {
        next = { ...next, attrs: { ...node.attrs, pageId: null, title: "" } }
      }
    }
    if (Array.isArray(node.content)) next = { ...next, content: node.content.map(visit) }
    return next
  }
  return visit(content)
}

/**
 * Page mentions with their current titles, for the export. Pages the lookup
 * did not return are written as "Erişilemeyen Sayfa". A failed request keeps
 * the stored titles and links, as the editor does.
 */
export async function withCurrentPageMentions(content: unknown): Promise<unknown> {
  const ids = pageMentionIds(content)
  if (ids.length === 0) return content

  const titles = new Map<string, PageTitle>()
  const unavailable = new Set<string>()
  for (let start = 0; start < ids.length; start += TITLES_PER_REQUEST) {
    const batch = ids.slice(start, start + TITLES_PER_REQUEST)
    const pages = await fetchPageTitles(batch)
    if (!pages) continue
    pages.forEach((page) => titles.set(page.id, page))
    batch.filter((id) => !titles.has(id)).forEach((id) => unavailable.add(id))
  }
  return applyPageMentionTitles(content, titles, unavailable)
}

/** Makes page mention links absolute, so they work from the saved file. */
export function finishMentionsForExport(container: HTMLElement): void {
  container.querySelectorAll<HTMLAnchorElement>("a.mention-page").forEach((link) => {
    const href = link.getAttribute("href")
    if (href) link.setAttribute("href", new URL(href, location.origin).href)
  })
}
