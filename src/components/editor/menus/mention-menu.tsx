"use client"

import {
  Fragment,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { Extension } from "@tiptap/core"
import { ReactRenderer } from "@tiptap/react"
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion"
import type { VirtualElement } from "@floating-ui/dom"
import { AtSign, CalendarDays, FileSymlink, UserRound } from "lucide-react"
import { toast } from "sonner"
import { PageIcon } from "@/components/page-icon"
import { todayIso } from "@/lib/date-mention"
import { reportUnauthorized } from "@/lib/session-check"
import { cn } from "@/lib/utils"
import type { SlashItem } from "../slash-item"
import { insertDateMention } from "../extensions/mention"
import { floatPanel, type FloatingHandle } from "./floating"
import type { TextRange } from "./slash-search"
import {
  MentionSource,
  buildMentionSections,
  createMentionPlugins,
  dismissMentionTransaction,
  mentionScopeAt,
  openMentionMenu,
  type MentionChoice,
  type MentionDataSource,
  type MentionFetchers,
  type MentionGroup,
  type MentionPage,
  type MentionPerson,
  type MentionRender,
  type MentionRow,
  type MentionScope,
} from "./mention-plugin"

// ---------------------------------------------------------------------------
// Data from the server

/** The request was answered with 401; the sign-in dialog takes over. */
class SignedOutError extends Error {}

async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal })
  if (res.status === 401) {
    void reportUnauthorized()
    throw new SignedOutError()
  }
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.json()
}

function toPeople(data: unknown): MentionPerson[] {
  if (!Array.isArray(data)) return []
  return data.flatMap((row) =>
    row && typeof row.id === "string" && typeof row.name === "string"
      ? [{ id: row.id, name: row.name }]
      : []
  )
}

function toPages(data: unknown): MentionPage[] {
  if (!Array.isArray(data)) return []
  return data.flatMap((row) =>
    row && typeof row.id === "string" && typeof row.title === "string"
      ? [{ id: row.id, title: row.title, icon: typeof row.icon === "string" ? row.icon : null }]
      : []
  )
}

const browserFetchers: MentionFetchers = {
  people: async (pageId, signal) =>
    toPeople(await getJson(`/api/documents/${encodeURIComponent(pageId)}/people`, signal)),
  searchPages: async (query, signal) =>
    toPages(await getJson(`/api/search?q=${encodeURIComponent(query)}`, signal)),
  recentPages: async (signal) => toPages(await getJson("/api/documents?recent=true", signal)),
}

const LOAD_ERROR: Record<"people" | "pages", string> = {
  people: "Kişiler yüklenemedi.",
  pages: "Sayfalar aranamadı.",
}

// ---------------------------------------------------------------------------
// The list

export interface MentionListProps {
  query: string
  scope: MentionScope
  source: MentionDataSource
  onChoose: (choice: MentionChoice) => void
}

export interface MentionListHandle {
  /** Handles a key typed in the editor; true when the menu used it. */
  onKeyDown: (event: KeyboardEvent) => boolean
}

const LOADING_TEXT: Record<MentionGroup, string> = {
  Tarih: "",
  Kişiler: "Kişiler yükleniyor.",
  Sayfalar: "Sayfalar aranıyor.",
}

function Emphasis({ text, range }: { text: string; range?: TextRange }) {
  if (!range) return <>{text}</>
  return (
    <>
      {text.slice(0, range.start)}
      <b className="font-bold">{text.slice(range.start, range.end)}</b>
      {text.slice(range.end)}
    </>
  )
}

function RowIcon({ choice }: { choice: MentionChoice }) {
  if (choice.kind === "page") return <PageIcon icon={choice.page.icon} size={16} />
  const Icon = choice.kind === "date" ? CalendarDays : UserRound
  return <Icon className="h-4 w-4" aria-hidden="true" />
}

interface RowProps {
  index: number
  row: MentionRow
  selected: boolean
  onPick: () => void
  onHover: () => void
}

// Same look as the rows of the slash menu (menus/slash-menu.tsx).
function Row({ index, row, selected, onPick, onHover }: RowProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      data-index={index}
      tabIndex={-1}
      // The editor keeps the focus and the cursor while the menu is used.
      onMouseDown={(e) => e.preventDefault()}
      onMouseMove={onHover}
      onClick={onPick}
      className={cn(
        "flex min-h-11 w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-md px-2 text-left text-sm transition-colors",
        selected ? "bg-accent-soft" : "hover:bg-foreground/[0.06]"
      )}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-background">
        <RowIcon choice={row.choice} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          <Emphasis text={row.title} range={row.range} />
        </span>
        {row.detail && (
          <span className="block truncate text-[13px] text-muted-foreground">{row.detail}</span>
        )}
      </span>
    </button>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="presentation"
      data-heading=""
      className="px-2 pb-0.5 pt-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground"
    >
      {children}
    </p>
  )
}

function KeyHints() {
  return (
    <div
      aria-hidden="true"
      className="flex shrink-0 gap-3 border-t border-border p-2 text-xs text-muted-foreground pointer-coarse:hidden"
    >
      <span>
        <kbd className="font-sans">↑↓</kbd> Gezin
      </span>
      <span>
        <kbd className="font-sans">Enter</kbd> Ekle
      </span>
      <span>
        <kbd className="font-sans">Esc</kbd> Kapat
      </span>
    </div>
  )
}

/**
 * The list under "@": dates, people and pages. Keys arrive from the editor
 * (which keeps the focus); the selected row is kept in view.
 */
export const MentionList = forwardRef<MentionListHandle, MentionListProps>(function MentionList(
  { query, scope, source, onChoose },
  ref
) {
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
  const sections = buildMentionSections({ query, scope, snapshot, today: todayIso() })
  const rows = sections.flatMap((section) => section.rows)
  const loading = sections.some((section) => section.loading)

  const [selected, setSelected] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  // A new query starts again from the first result.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the selection for a new query
    setSelected(0)
  }, [query, scope])

  // Results arrive while the menu is open; keep the index in range.
  const active = Math.min(selected, Math.max(0, rows.length - 1))

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (rows.length === 0) return false
      switch (event.key) {
        case "ArrowDown":
          setSelected((i) => (Math.min(i, rows.length - 1) + 1) % rows.length)
          return true
        case "ArrowUp":
          setSelected((i) => (Math.min(i, rows.length - 1) - 1 + rows.length) % rows.length)
          return true
        case "Enter":
          onChoose(rows[active].choice)
          return true
        default:
          return false
      }
    },
  }))

  useLayoutEffect(() => {
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (!list || !row) return
    if (active === 0) {
      list.scrollTop = 0
      return
    }
    // The first row of a group brings its heading into view too.
    const heading = row.previousElementSibling
    const top =
      heading instanceof HTMLElement && heading.dataset.heading !== undefined
        ? heading.offsetTop
        : row.offsetTop
    const bottom = row.offsetTop + row.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight
    }
  }, [active, rows.length])

  // Index of each section's first row in the flat list the keys walk.
  const starts = sections.map((_, i) =>
    sections.slice(0, i).reduce((sum, section) => sum + section.rows.length, 0)
  )

  return (
    <div className="animate-fade-in flex max-h-[var(--mention-menu-max-h,360px)] w-80 max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[10px] border border-border bg-popover text-popover-foreground shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
      <div
        ref={listRef}
        role="listbox"
        aria-label="Anma Ekle"
        aria-busy={loading}
        className="relative flex min-h-0 flex-1 flex-col gap-px overflow-y-auto overscroll-contain p-1"
      >
        {sections.map((section, sectionIndex) => (
          <Fragment key={section.group}>
            <Heading>{section.group}</Heading>
            {section.rows.length === 0 && section.loading && (
              <p role="presentation" className="px-2 py-2 text-sm text-muted-foreground">
                {LOADING_TEXT[section.group]}
              </p>
            )}
            {section.rows.map((row, rowIndex) => {
              const index = starts[sectionIndex] + rowIndex
              return (
                <Row
                  key={row.key}
                  index={index}
                  row={row}
                  selected={index === active}
                  onPick={() => onChoose(row.choice)}
                  onHover={() => setSelected(index)}
                />
              )
            })}
          </Fragment>
        ))}
      </div>
      <KeyHints />
    </div>
  )
})

// ---------------------------------------------------------------------------
// Placement and the editor extension

const MENU_MAX_HEIGHT = 360

type MenuProps = SuggestionProps<MentionChoice, MentionChoice>

/** Mounts the list at the top of the page and keeps it next to the "@". */
function mentionMenuRenderer(source: MentionSource): MentionRender {
  return () => {
    let component: ReactRenderer<MentionListHandle, MentionListProps> | null = null
    let layer: HTMLDivElement | null = null
    let floating: FloatingHandle | null = null
    let latest: MenuProps | null = null
    let lastRect = new DOMRect()

    const close = () => {
      floating?.stop()
      layer?.remove()
      component?.destroy()
      floating = null
      layer = null
      component = null
      latest = null
    }

    const listProps = (props: MenuProps): MentionListProps => {
      const scope = mentionScopeAt(props.editor.state, props.range.from)
      // Pages are searched as the query changes; people come with begin().
      if (scope !== "person") source.searchPages(props.query)
      return { query: props.query, scope, source, onChoose: (choice) => props.command(choice) }
    }

    return {
      onStart: (props: MenuProps) => {
        close()
        latest = props
        source.begin()
        component = new ReactRenderer(MentionList, { editor: props.editor, props: listProps(props) })

        const panel = document.createElement("div")
        panel.className = "mention-menu-layer"
        panel.style.zIndex = "60"
        panel.appendChild(component.element)
        document.body.appendChild(panel)
        layer = panel

        const reference: VirtualElement = {
          getBoundingClientRect: () => {
            const rect = latest?.clientRect?.()
            if (rect) lastRect = rect
            return lastRect
          },
          contextElement: props.editor.view.dom,
        }
        // Below the "@", or above it when there is no room below, and always
        // inside the window.
        floating = floatPanel(reference, panel, {
          placement: "bottom-start",
          fallbackPlacements: ["top-start"],
          gap: 6,
          fitHeight: (available) =>
            panel.style.setProperty(
              "--mention-menu-max-h",
              `${Math.max(120, Math.min(MENU_MAX_HEIGHT, available))}px`
            ),
        })
      },

      onUpdate: (props: MenuProps) => {
        latest = props
        component?.updateProps(listProps(props))
        floating?.update()
      },

      onKeyDown: ({ event, range, view }: SuggestionKeyDownProps) => {
        if (event.key === "Escape") {
          // The menu closes and the typed text stays as it is.
          view.dispatch(dismissMentionTransaction(view.state, range.from))
          return true
        }
        return component?.ref?.onKeyDown(event) ?? false
      },

      onExit: () => close(),
    }
  }
}

/**
 * The "@" menu. Register it together with the mention nodes
 * (extensions/mention.tsx). People are those of the page the editor shows,
 * which `setSubPageParent` tells the editor.
 */
export const MentionSuggestion = Extension.create({
  name: "mentionSuggestion",

  addProseMirrorPlugins() {
    const editor = this.editor
    const source = new MentionSource({
      fetchers: browserFetchers,
      getPageId: () => editor.storage.subPage?.parentId ?? null,
      onError: (what, error) => {
        if (error instanceof SignedOutError) return
        console.error(`Mention menu: loading ${what} failed:`, error)
        // One message at a time, however many requests fail in a row.
        toast.error(LOAD_ERROR[what], { id: `mention-${what}-error` })
      },
    })
    return createMentionPlugins({ editor, source, render: mentionMenuRenderer(source) })
  },
})

// ---------------------------------------------------------------------------
// Slash menu entries

const GROUP = "Temel Bloklar"

/** Slash menu entries of the inline date and the two mentions. */
export const mentionItems: SlashItem[] = [
  {
    title: "Tarih",
    description: "Metnin içine bir tarih ekle.",
    icon: CalendarDays,
    group: GROUP,
    keywords: ["tarih", "gün", "bugün", "takvim", "son tarih", "date"],
    run: (editor, range) => insertDateMention(editor, range),
  },
  {
    title: "Sayfa Anma",
    description: "Metnin içinde başka bir sayfayı an.",
    icon: FileSymlink,
    group: GROUP,
    keywords: ["anma", "sayfa", "bağlantı", "bahset", "mention"],
    run: (editor, range) => openMentionMenu(editor, range, "page"),
  },
  {
    title: "Kişi Anma",
    description: "Sayfayı görebilen birini adıyla an.",
    icon: AtSign,
    group: GROUP,
    keywords: ["anma", "kişi", "kullanıcı", "bahset", "etiketle", "mention"],
    run: (editor, range) => openMentionMenu(editor, range, "person"),
  },
]
