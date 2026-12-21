import type { CSSProperties } from "react"
import { TAG_COLOR_KEYS, isTagColor, type TagColor } from "@/lib/tag-rules"
import {
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  findColor,
} from "@/components/editor/menus/text-colors"

/**
 * Colour values of the tag palette. Where the editor palette already has a
 * value for a key it is reused: its text colour for the dot and the chip
 * text, its highlight colour for the chip background. The rest is filled in
 * here with the same lightness, so all eight read alike in both themes.
 */
interface TagTone {
  label: string
  /** Dot and chip text: light theme, dark theme. */
  fg: [string, string]
  /** Chip background: light theme, dark theme. */
  bg: [string, string]
}

const EXTRA: Record<TagColor, Partial<TagTone> & { label: string }> = {
  gray: { label: "Gri", bg: ["#efeeec", "#2f2f2f"] },
  blue: { label: "Mavi" },
  green: { label: "Yeşil" },
  yellow: { label: "Sarı", fg: ["#7a5d00", "#e0c060"] },
  orange: { label: "Turuncu", bg: ["#fbeadb", "#4a2f17"] },
  red: { label: "Kırmızı" },
  pink: { label: "Pembe", fg: ["#a8326b", "#f08cbf"] },
  purple: { label: "Mor", fg: ["#7445a8", "#bc9be8"], bg: ["#f0e8f8", "#36284a"] },
}

function tone(key: TagColor): TagTone {
  const text = findColor(TEXT_COLORS, key)
  const highlight = findColor(HIGHLIGHT_COLORS, key)
  const extra = EXTRA[key]
  return {
    label: extra.label,
    fg: extra.fg ?? [text!.light, text!.dark],
    bg: extra.bg ?? [highlight!.light, highlight!.dark],
  }
}

export const TAG_TONES: Readonly<Record<TagColor, TagTone>> = Object.fromEntries(
  TAG_COLOR_KEYS.map((key) => [key, tone(key)])
) as Record<TagColor, TagTone>

/** Palette entries in menu order, for colour pickers. */
export const TAG_PALETTE = TAG_COLOR_KEYS.map((key) => ({ key, label: TAG_TONES[key].label }))

function toneOf(color: string): TagTone {
  return TAG_TONES[isTagColor(color) ? color : "gray"]
}

/**
 * Custom properties for one tag colour. Pair with `tagChipClass` or
 * `tagDotClass`, which pick the light or dark value per theme.
 */
export function tagColorStyle(color: string): CSSProperties {
  const t = toneOf(color)
  return {
    "--tag-fg": t.fg[0],
    "--tag-fg-dark": t.fg[1],
    "--tag-bg": t.bg[0],
    "--tag-bg-dark": t.bg[1],
  } as CSSProperties
}

export function tagColorLabel(color: string): string {
  return toneOf(color).label
}

export const tagChipClass =
  "bg-[var(--tag-bg)] text-[var(--tag-fg)] dark:bg-[var(--tag-bg-dark)] dark:text-[var(--tag-fg-dark)]"

export const tagDotClass = "bg-[var(--tag-fg)] dark:bg-[var(--tag-fg-dark)]"
