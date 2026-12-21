"use client"

import { useEffect } from "react"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTags } from "@/stores/use-tags"
import { tagChipClass, tagColorStyle } from "./tag-colors"
import { TagDot } from "./tag-parts"

/**
 * Tag chips for the search dialog. Choosing one limits the results to pages
 * with that tag (together with the typed text); choosing it again lifts the
 * filter. Renders nothing for a user without tags.
 */
export function SearchTagFilter() {
  const tags = useTags((s) => s.tags)
  const loaded = useTags((s) => s.loaded)
  const selectedId = useTags((s) => s.searchTagId)

  useEffect(() => {
    if (!loaded) void useTags.getState().load()
  }, [loaded])

  if (tags.length === 0) return null

  return (
    <div
      role="group"
      aria-label="Etikete Göre Süz"
      className="flex max-h-[4.25rem] flex-wrap gap-1.5 overflow-y-auto pt-2"
    >
      {tags.map((tag) => {
        const on = tag.id === selectedId
        return (
          <button
            key={tag.id}
            type="button"
            aria-pressed={on}
            // Keep focus in the search field so typing can go on.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => useTags.getState().setSearchTagId(on ? null : tag.id)}
            style={tagColorStyle(tag.color)}
            className={cn(
              "inline-flex h-6 max-w-[12rem] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors pointer-coarse:h-8",
              on
                ? cn(tagChipClass, "border-[var(--tag-fg)] dark:border-[var(--tag-fg-dark)]")
                : "border-border text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
            )}
          >
            {on ? (
              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <TagDot color={tag.color} className="h-2 w-2" />
            )}
            <span className="truncate">{tag.name}</span>
          </button>
        )
      })}
    </div>
  )
}
