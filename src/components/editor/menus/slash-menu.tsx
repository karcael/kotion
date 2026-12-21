"use client"

import {
  Fragment,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { ChevronLeft, Columns2, Columns3, Columns4, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { SlashHit, TextRange } from "./slash-search"
import { COLUMN_COUNTS, type SlashMenuItem, type SlashStep } from "./slash-items"
import type { SlashChoice } from "./slash-plugins"

export interface SlashMenuProps {
  hits: SlashHit<SlashMenuItem>[]
  query: string
  onChoose: (choice: SlashChoice) => void
}

export interface SlashMenuHandle {
  /** Handles a key typed in the editor; true when the menu used it. */
  onKeyDown: (event: KeyboardEvent) => boolean
}

const COLUMN_OPTIONS: { count: number; title: string; description: string; icon: LucideIcon }[] = [
  { count: 2, title: "2 Sütun", description: "İki eşit sütun.", icon: Columns2 },
  { count: 3, title: "3 Sütun", description: "Üç eşit sütun.", icon: Columns3 },
  { count: 4, title: "4 Sütun", description: "Dört eşit sütun.", icon: Columns4 },
].filter((o) => (COLUMN_COUNTS as readonly number[]).includes(o.count))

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

/** Second line of a result: the description, or the keyword that matched. */
function Detail({ hit }: { hit: SlashHit<SlashMenuItem> }) {
  if (hit.field === "keyword") {
    const others = hit.item.keywords.filter((k) => k !== hit.keyword)
    return (
      <>
        Anahtar kelime: <Emphasis text={hit.keyword} range={hit.range} />
        {others.length > 0 && `, ${others.join(", ")}`}.
      </>
    )
  }
  return (
    <Emphasis
      text={hit.item.description}
      range={hit.field === "description" ? hit.range : undefined}
    />
  )
}

interface RowProps {
  index: number
  icon: LucideIcon
  selected: boolean
  title: React.ReactNode
  detail: React.ReactNode
  onPick: () => void
  onHover: () => void
}

function Row({ index, icon: Icon, selected, title, detail, onPick, onHover }: RowProps) {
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
        "flex min-h-11 w-full shrink-0 items-center gap-2.5 rounded-md px-2 text-left text-sm transition-colors",
        selected ? "bg-accent-soft" : "hover:bg-foreground/[0.06]"
      )}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-background">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{detail}</span>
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

function KeyHints({ back }: { back: boolean }) {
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
        <kbd className="font-sans">Esc</kbd> {back ? "Geri" : "Kapat"}
      </span>
    </div>
  )
}

/**
 * The list under the slash. Keys arrive from the editor (which keeps the
 * focus); the selected row is kept in view.
 */
export const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuProps>(function SlashMenu(
  { hits, query, onChoose },
  ref
) {
  const [selected, setSelected] = useState(0)
  const [step, setStep] = useState<SlashStep | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // A new query starts again from the first result.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the selection for new results
    setSelected(0)
    setStep(null)
  }, [hits])

  const rowCount = step === "columns" ? COLUMN_OPTIONS.length : hits.length
  // The reset above runs after a render; until then keep the index in range.
  const active = Math.min(selected, Math.max(0, rowCount - 1))

  const pickHit = (index: number) => {
    const hit = hits[index]
    if (!hit) return
    if (hit.item.step === "columns") {
      setStep("columns")
      setSelected(0)
      return
    }
    onChoose({ kind: "item", item: hit.item })
  }

  const pickColumns = (index: number) => {
    const option = COLUMN_OPTIONS[index]
    if (option) onChoose({ kind: "columns", count: option.count })
  }

  const leaveStep = () => {
    const index = hits.findIndex((h) => h.item.step === step)
    setStep(null)
    setSelected(Math.max(0, index))
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (rowCount === 0) return false
      switch (event.key) {
        case "ArrowDown":
          setSelected((i) => (i + 1) % rowCount)
          return true
        case "ArrowUp":
          setSelected((i) => (i - 1 + rowCount) % rowCount)
          return true
        case "Enter":
          if (step === "columns") pickColumns(active)
          else pickHit(active)
          return true
        case "Escape":
          if (!step) return false
          leaveStep()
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
  }, [active, step, hits])

  let body: React.ReactNode
  if (step === "columns") {
    body = (
      <>
        <div className="flex items-center gap-1 px-1 pb-1 pt-0.5">
          <button
            type="button"
            aria-label="Geri"
            title="Geri"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={leaveStep}
            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground pointer-coarse:h-11 pointer-coarse:w-11"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-medium">Sütunlar</span>
        </div>
        {COLUMN_OPTIONS.map((option, index) => (
          <Row
            key={option.count}
            index={index}
            icon={option.icon}
            selected={index === active}
            title={option.title}
            detail={option.description}
            onPick={() => pickColumns(index)}
            onHover={() => setSelected(index)}
          />
        ))}
      </>
    )
  } else {
    const searching = query.trim().length > 0
    body = hits.map((hit, index) => {
      const heading = searching
        ? index === 0 && "Eşleşenler"
        : hits[index - 1]?.item.group !== hit.item.group && hit.item.group
      return (
        <Fragment key={`${hit.item.group}:${hit.item.title}`}>
          {heading && <Heading>{heading}</Heading>}
          <Row
            index={index}
            icon={hit.item.icon}
            selected={index === active}
            title={
              <Emphasis
                text={hit.item.title}
                range={hit.field === "title" ? hit.range : undefined}
              />
            }
            detail={<Detail hit={hit} />}
            onPick={() => pickHit(index)}
            onHover={() => setSelected(index)}
          />
        </Fragment>
      )
    })
  }

  return (
    <div className="animate-fade-in flex max-h-[var(--slash-menu-max-h,360px)] w-80 max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[10px] border border-border bg-popover text-popover-foreground shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
      <div
        ref={listRef}
        role="listbox"
        aria-label={step === "columns" ? "Sütun Sayısı" : "Blok Ekle"}
        className="relative flex min-h-0 flex-1 flex-col gap-px overflow-y-auto overscroll-contain p-1"
      >
        {body}
      </div>
      <KeyHints back={step !== null} />
    </div>
  )
})
