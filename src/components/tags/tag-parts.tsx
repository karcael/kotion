"use client"

import { useRef } from "react"
import { Check, X } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TagColor } from "@/lib/tag-rules"
import {
  TAG_PALETTE,
  tagChipClass,
  tagColorStyle,
  tagDotClass,
} from "./tag-colors"

/** Small round colour mark of a tag. */
export function TagDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={tagColorStyle(color)}
      className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", tagDotClass, className)}
    />
  )
}

interface TagChipProps {
  name: string
  color: string
  /** Opens what the tag leads to (the search filtered by it). */
  onOpen?: () => void
  /** Shows a remove button inside the chip. */
  onRemove?: () => void
  className?: string
}

/** A tag as a coloured pill, used under the page title. */
export function TagChip({ name, color, onOpen, onRemove, className }: TagChipProps) {
  return (
    <span
      style={tagColorStyle(color)}
      className={cn(
        "group/chip inline-flex h-6 max-w-full items-center rounded-full text-xs font-medium pointer-coarse:h-8",
        tagChipClass,
        className
      )}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          title={`${name} etiketli sayfaları göster`}
          className={cn(
            "min-w-0 cursor-pointer truncate rounded-full pl-2.5 -outline-offset-2 hover:underline",
            onRemove ? "pr-1" : "pr-2.5"
          )}
        >
          {name}
        </button>
      ) : (
        <span className={cn("min-w-0 truncate pl-2.5", onRemove ? "pr-1" : "pr-2.5")}>
          {name}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${name} etiketini kaldır`}
          title="Etiketi Kaldır"
          className="mr-1 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-60 transition-opacity hover:bg-black/10 hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-white/15 pointer-coarse:h-6 pointer-coarse:w-6"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </span>
  )
}

interface TagColorPickerProps {
  value: TagColor
  onChange: (color: TagColor) => void
  /** Accessible name of the group. */
  label?: string
  /** Lets a dialog put the first focus on the chosen colour. */
  autoFocus?: boolean
  className?: string
}

/**
 * The eight tag colours as a radio group: Tab enters at the chosen colour,
 * the arrow keys move between colours.
 */
export function TagColorPicker({
  value,
  onChange,
  label = "Etiket Rengi",
  autoFocus,
  className,
}: TagColorPickerProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = -1
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % TAG_PALETTE.length
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = (index - 1 + TAG_PALETTE.length) % TAG_PALETTE.length
    else if (e.key === "Home") next = 0
    else if (e.key === "End") next = TAG_PALETTE.length - 1
    if (next < 0) return
    e.preventDefault()
    e.stopPropagation()
    onChange(TAG_PALETTE[next].key)
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {TAG_PALETTE.map((color, index) => {
        const selected = color.key === value
        return (
          <button
            key={color.key}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={color.label}
            title={color.label}
            tabIndex={selected ? 0 : -1}
            data-autofocus={autoFocus && selected ? "" : undefined}
            onClick={() => onChange(color.key)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            style={tagColorStyle(color.key)}
            className={cn(
              "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition-shadow pointer-coarse:h-9 pointer-coarse:w-9",
              tagChipClass,
              selected
                ? "border-[var(--tag-fg)] ring-2 ring-ring ring-offset-1 ring-offset-popover dark:border-[var(--tag-fg-dark)]"
                : "border-[var(--tag-fg)]/40 hover:border-[var(--tag-fg)] dark:border-[var(--tag-fg-dark)]/40"
            )}
          >
            {selected ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <span className={cn("h-2.5 w-2.5 rounded-full", tagDotClass)} aria-hidden="true" />
            )}
          </button>
        )
      })}
    </div>
  )
}
