"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Check, Plus, Search } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import {
  MAX_TAGS_PER_PAGE,
  matchesTagQuery,
  nextTagColor,
  parseTagName,
  tagNameKey,
  type TagColor,
} from "@/lib/tag-rules"
import { useTags, type TagItem } from "@/stores/use-tags"
import { TagColorPicker, TagDot } from "./tag-parts"

const LIMIT_ERROR = `Bir sayfaya en fazla ${MAX_TAGS_PER_PAGE} etiket ekleyebilirsin.`

type Option = { kind: "tag"; tag: TagItem } | { kind: "create"; name: string }

/**
 * Content of the "Etiket Ekle" popover: a search field over the user's tags,
 * a tick for the tags on the page, and an entry that creates a new tag from
 * what was typed when no tag has that name. The field keeps focus; the arrow
 * keys move through the list and Enter toggles or creates.
 */
export function TagPicker({ documentId }: { documentId: string }) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<(HTMLLIElement | null)[]>([])
  const tags = useTags((s) => s.tags)
  const pageTagIds = useTags((s) => s.pageTags[documentId])
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  // The new tag's colour follows the rotation until the user picks one.
  const [chosenColor, setChosenColor] = useState<TagColor | null>(null)
  const [creating, setCreating] = useState(false)

  const selected = useMemo(() => new Set(pageTagIds ?? []), [pageTagIds])
  const newColor = chosenColor ?? nextTagColor(tags.length)

  const parsed = parseTagName(query)
  const exists =
    parsed.ok && tags.some((t) => tagNameKey(t.name) === tagNameKey(parsed.name))

  const options: Option[] = tags
    .filter((t) => matchesTagQuery(t.name, query))
    .map((tag): Option => ({ kind: "tag", tag }))
  if (parsed.ok && !exists) options.push({ kind: "create", name: parsed.name })

  const active = Math.min(activeIndex, Math.max(0, options.length - 1))

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    optionRefs.current[active]?.scrollIntoView({ block: "nearest" })
  }, [active])

  const toggle = (tag: TagItem) => {
    const current = useTags.getState().pageTags[documentId] ?? []
    if (current.includes(tag.id)) {
      void useTags.getState().setPageTags(
        documentId,
        current.filter((id) => id !== tag.id)
      )
      return
    }
    if (current.length >= MAX_TAGS_PER_PAGE) {
      toast.error(LIMIT_ERROR, { id: "page-tags-limit" })
      return
    }
    void useTags.getState().setPageTags(documentId, [...current, tag.id])
  }

  const create = async (name: string) => {
    if (creating) return
    const current = useTags.getState().pageTags[documentId] ?? []
    if (current.length >= MAX_TAGS_PER_PAGE) {
      toast.error(LIMIT_ERROR, { id: "page-tags-limit" })
      return
    }
    setCreating(true)
    try {
      const tag = await useTags.getState().createTag(name, newColor)
      if (!tag) return
      setQuery("")
      setChosenColor(null)
      setActiveIndex(0)
      const latest = useTags.getState().pageTags[documentId] ?? []
      await useTags.getState().setPageTags(documentId, [...latest, tag.id])
    } finally {
      setCreating(false)
      inputRef.current?.focus()
    }
  }

  const choose = (option: Option | undefined) => {
    if (!option) return
    if (option.kind === "tag") toggle(option.tag)
    else void create(option.name)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && options.length > 0) {
      e.preventDefault()
      setActiveIndex((active + 1) % options.length)
    } else if (e.key === "ArrowUp" && options.length > 0) {
      e.preventDefault()
      setActiveIndex((active - 1 + options.length) % options.length)
    } else if (e.key === "Enter") {
      e.preventDefault()
      choose(options[active])
    }
  }

  const showCreateColor = options.some((o) => o.kind === "create")
  const nameError = !parsed.ok && query.trim() !== "" ? parsed.error : null

  return (
    <div className="flex w-72 max-w-[calc(100vw-16px)] flex-col">
      <div className="relative p-2">
        <Search
          className="pointer-events-none absolute left-4.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Etiket Ara veya Oluştur"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={options.length > 0 ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Etiket ara veya oluştur..."
          autoComplete="off"
          spellCheck={false}
          className="h-8 pl-8"
        />
      </div>

      {nameError && (
        <p role="alert" className="px-3 pb-2 text-[13px] text-danger">
          {nameError}
        </p>
      )}

      {tags.length === 0 && !query.trim() ? (
        <p className="px-3 pb-3 text-[13px] text-muted-foreground">
          Henüz etiketin yok. Bir ad yazıp Enter ile ilk etiketini oluşturabilirsin.
        </p>
      ) : options.length === 0 && !nameError ? (
        <p className="px-3 pb-3 text-[13px] text-muted-foreground">Etiket bulunamadı.</p>
      ) : (
        <ul
          id={listId}
          role="listbox"
          aria-label="Etiketler"
          aria-multiselectable="true"
          className="max-h-64 overflow-y-auto border-t border-border p-1"
        >
          {options.map((option, index) => {
            const isActive = index === active
            const common = {
              id: `${listId}-${index}`,
              ref: (el: HTMLLIElement | null) => {
                optionRefs.current[index] = el
              },
              // Keep focus in the field so typing and the keys go on working.
              onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
              onMouseMove: () => {
                if (activeIndex !== index) setActiveIndex(index)
              },
              onClick: () => choose(option),
              className: cn(
                "flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] pointer-coarse:min-h-11",
                isActive && "bg-foreground/[0.06]"
              ),
            }
            if (option.kind === "tag") {
              const on = selected.has(option.tag.id)
              return (
                <li key={option.tag.id} role="option" aria-selected={on} {...common}>
                  <span className="flex w-4 shrink-0 justify-center">
                    {on && <Check className="h-4 w-4 text-accent" aria-hidden="true" />}
                  </span>
                  <TagDot color={option.tag.color} />
                  <span className="min-w-0 flex-1 truncate">{option.tag.name}</span>
                </li>
              )
            }
            return (
              <li
                key="create"
                role="option"
                aria-selected={false}
                aria-disabled={creating || undefined}
                {...common}
              >
                <span className="flex w-4 shrink-0 justify-center">
                  <Plus className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </span>
                <TagDot color={newColor} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">“{option.name}”</span> adında yeni
                  etiket oluştur
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {showCreateColor && (
        <div className="flex flex-col gap-1.5 border-t border-border px-3 py-2">
          <span className="text-xs text-muted-foreground">Yeni Etiketin Rengi</span>
          <TagColorPicker
            value={newColor}
            onChange={setChosenColor}
            label="Yeni Etiketin Rengi"
          />
        </div>
      )}
    </div>
  )
}
