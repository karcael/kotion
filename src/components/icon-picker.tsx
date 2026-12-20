"use client"

import { createElement, useEffect, useMemo, useRef, useState } from "react"
import { icons } from "lucide-react"
import { cn } from "@/lib/utils"
import { EMOJI_CATEGORIES } from "@/lib/emoji-data"
import { FAVORITE_ICONS, searchIconNames } from "@/lib/icon-search"
import { foldForSearch } from "@/lib/text-fold"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ICON_COLORS, categorizeIcons } from "./page-icon"

interface IconPickerProps {
  onSelect: (icon: string) => void
  onClose: () => void
}

type Tab = "icons" | "emoji"

const ALL = "all"
// Categories drawn at first and added each time the list end scrolls into view.
const CATEGORY_BATCH = 3
// Upper bound for one search result, so a broad query stays responsive.
const MAX_RESULTS = 400

const chipClass = (active: boolean) =>
  cn(
    "h-7 shrink-0 rounded-full border px-2.5 text-[13px] transition-colors pointer-coarse:h-9",
    active
      ? "border-foreground bg-foreground text-background"
      : "border-input text-foreground hover:bg-foreground/[0.06]"
  )

const headingClass =
  "pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"

const cellClass =
  "flex aspect-square items-center justify-center rounded-md transition-colors hover:bg-foreground/[0.07] pointer-coarse:min-h-10"

/**
 * Chooses a page icon: an icon from the icon set (in a colour) or an emoji.
 * Icons open on a short list of favourites, followed by every icon grouped by
 * category; the search understands Turkish words.
 */
export function IconPicker({ onSelect, onClose }: IconPickerProps) {
  const [tab, setTab] = useState<Tab>("icons")
  const [search, setSearch] = useState("")
  const [color, setColor] = useState(ICON_COLORS[5].value)
  const [category, setCategory] = useState(ALL)
  const [shown, setShown] = useState(CATEGORY_BATCH)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const categories = useMemo(() => categorizeIcons(), [])
  const categoryNames = useMemo(() => Object.keys(categories), [categories])
  const allNames = useMemo(() => Object.keys(icons), [])
  const query = search.trim()

  const results = useMemo(
    () => (query ? searchIconNames(query, allNames).slice(0, MAX_RESULTS) : []),
    [query, allNames]
  )

  const visibleCategories =
    category === ALL ? categoryNames.slice(0, shown) : [category]

  // Draw further categories as the end of the list comes into view.
  useEffect(() => {
    const sentinel = sentinelRef.current
    const root = listRef.current
    if (!sentinel || !root) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown((n) => Math.min(n + CATEGORY_BATCH, categoryNames.length))
        }
      },
      { root, rootMargin: "200px" }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [categoryNames.length, tab, query, category, shown])

  const switchTab = (next: Tab) => {
    setTab(next)
    setSearch("")
    listRef.current?.scrollTo({ top: 0 })
  }

  const iconButton = (name: string) => {
    const Comp = icons[name as keyof typeof icons]
    if (!Comp) return null
    return (
      <button
        key={name}
        type="button"
        title={name}
        aria-label={name}
        onClick={() => onSelect(`lucide:${name}:${color}`)}
        className={cellClass}
      >
        {createElement(Comp, { size: 18, color, strokeWidth: 2, "aria-hidden": true })}
      </button>
    )
  }

  const iconGrid = (names: string[]) => (
    <div className="grid grid-cols-8 gap-0.5 sm:grid-cols-10">{names.map(iconButton)}</div>
  )

  const foldedQuery = foldForSearch(query)
  const emojiCategories = Object.entries(EMOJI_CATEGORIES).filter(
    ([name]) => !query || foldForSearch(name).includes(foldedQuery)
  )

  return (
    <Modal id="icon-picker" title="İkon Seç" size="lg" flush onClose={onClose}>
      <div role="tablist" aria-label="İkon Türü" className="flex gap-5 border-b border-border px-6">
        {(
          [
            ["icons", "İkonlar"],
            ["emoji", "Emoji"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => switchTab(id)}
            className={cn(
              "-mb-px h-10 border-b-2 text-sm font-medium transition-colors",
              tab === id
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 px-6 pt-4">
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label={tab === "icons" ? "İkon Ara" : "Emoji Kategorisi Ara"}
          placeholder={
            tab === "icons" ? "İkon ara: takvim, kitap, hedef..." : "Kategori ara: yüzler, doğa..."
          }
          data-autofocus=""
        />

        {tab === "icons" && (
          <div role="group" aria-label="Renk" className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground">Renk</span>
            {ICON_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.name}
                aria-label={c.name}
                aria-pressed={color === c.value}
                onClick={() => setColor(c.value)}
                className={cn(
                  "h-5 w-5 rounded-full transition-transform pointer-coarse:h-7 pointer-coarse:w-7",
                  color === c.value
                    ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-popover"
                    : "hover:scale-110"
                )}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        )}
      </div>

      <div ref={listRef} className="mt-2 h-80 overflow-y-auto px-6 pb-3">
        {tab === "icons" && query && (
          <>
            {results.length > 0 ? (
              <>
                <p className={headingClass}>Sonuçlar</p>
                {iconGrid(results)}
              </>
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Bu aramayla eşleşen ikon yok.
              </p>
            )}
          </>
        )}

        {tab === "icons" && !query && (
          <>
            <p className={headingClass}>Sık Kullanılanlar</p>
            {iconGrid(FAVORITE_ICONS)}

            <p className={cn(headingClass, "pt-5")}>Tüm İkonlar</p>
            <div
              role="group"
              aria-label="Kategori"
              className="-mx-6 flex gap-1.5 overflow-x-auto px-6 pb-2"
            >
              <button
                type="button"
                aria-pressed={category === ALL}
                onClick={() => setCategory(ALL)}
                className={chipClass(category === ALL)}
              >
                Tümü
              </button>
              {categoryNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={category === name}
                  onClick={() => setCategory(name)}
                  className={chipClass(category === name)}
                >
                  {name}
                </button>
              ))}
            </div>

            {visibleCategories.map((name) => (
              <section key={name} aria-label={name}>
                <p className={headingClass}>
                  {name}{" "}
                  <span className="font-normal normal-case tracking-normal">
                    ({categories[name].length})
                  </span>
                </p>
                {iconGrid(categories[name])}
              </section>
            ))}
            {category === ALL && shown < categoryNames.length && (
              <div ref={sentinelRef} className="h-8" aria-hidden="true" />
            )}
          </>
        )}

        {tab === "emoji" && (
          <>
            {emojiCategories.map(([name, emojis]) => (
              <section key={name} aria-label={name}>
                <p className={headingClass}>{name}</p>
                <div className="grid grid-cols-8 gap-0.5 sm:grid-cols-10">
                  {emojis.map((emoji, i) => (
                    <button
                      key={`${emoji}-${i}`}
                      type="button"
                      onClick={() => onSelect(emoji)}
                      className={cn(cellClass, "text-[20px] leading-none")}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {emojiCategories.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Bu adla bir emoji kategorisi yok.
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex justify-end border-t border-border px-6 py-3">
        <Button variant="ghost" size="sm" onClick={() => onSelect("")}>
          İkonu Kaldır
        </Button>
      </div>
    </Modal>
  )
}
