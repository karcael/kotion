// Rules for personal page tags, as pure functions shared by the routes and
// the interface: name cleaning and validation, the key that decides when two
// names are the same tag, the colour palette and the Turkish sort order.

import { foldForSearch } from "./text-fold"

export const TAG_NAME_MAX_LENGTH = 40
/** How many of one user's tags a single page can carry. */
export const MAX_TAGS_PER_PAGE = 20
/** How many tags one user can have. Bounds the list every view loads. */
export const MAX_TAGS_PER_USER = 200
/** Upper bound for an id sent by the client; cuid ids are far shorter. */
const MAX_ID_LENGTH = 64

/**
 * Colour keys a tag can have. Every key of the editor's text and highlight
 * palette (`text-colors.ts`) plus purple, so there are eight. A tag stores
 * the key, never a colour value; the values live in the interface.
 */
export const TAG_COLOR_KEYS = [
  "gray",
  "blue",
  "green",
  "yellow",
  "orange",
  "red",
  "pink",
  "purple",
] as const

export type TagColor = (typeof TAG_COLOR_KEYS)[number]

const COLOR_SET: ReadonlySet<string> = new Set(TAG_COLOR_KEYS)

export function isTagColor(value: unknown): value is TagColor {
  return typeof value === "string" && COLOR_SET.has(value)
}

/** Colour for the n-th tag a user makes, so new tags do not all look alike. */
export function nextTagColor(index: number): TagColor {
  const i = Number.isFinite(index) && index > 0 ? Math.floor(index) : 0
  return TAG_COLOR_KEYS[i % TAG_COLOR_KEYS.length]
}

export type ParseResult<T> = { ok: true } & T | { ok: false; error: string }

const INVALID_REQUEST = "Geçersiz istek."

/** Answer when a name is already taken by another of the user's tags. */
export const DUPLICATE_TAG_ERROR = "Bu adda bir etiketin zaten var."

// Control characters except tabs and line breaks, which the whitespace rule
// turns into single spaces.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g

function normaliseName(value: string): string {
  return value.normalize("NFC").replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim()
}

/** Cleans a tag name and checks its length (1 to 40 characters). */
export function parseTagName(value: unknown): ParseResult<{ name: string }> {
  if (typeof value !== "string") return { ok: false, error: INVALID_REQUEST }
  const name = normaliseName(value)
  if (name.length === 0) return { ok: false, error: "Etiket adı boş olamaz." }
  // Counted in characters, so a letter outside the basic plane counts once.
  if ([...name].length > TAG_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Etiket adı en fazla ${TAG_NAME_MAX_LENGTH} karakter olabilir.`,
    }
  }
  return { ok: true, name }
}

/**
 * Key that decides when two names are the same tag: Turkish case folding,
 * so "İş" and "iş" (and "IŞIK" and "ışık") collide. Unlike the search
 * folding it keeps "ş" and "s" apart, because "kaş" and "kas" are different
 * words and both can be tags.
 */
export function tagNameKey(name: string): string {
  return normaliseName(name).toLocaleLowerCase("tr-TR")
}

const collator = new Intl.Collator("tr-TR", { sensitivity: "base", numeric: true })

/** Tags in Turkish alphabetical order; returns a new array. */
export function sortTags<T extends { id: string; name: string }>(tags: readonly T[]): T[] {
  return [...tags].sort(
    (a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}

/** Whether a tag name matches what was typed in a tag search field. */
export function matchesTagQuery(name: string, query: string): boolean {
  const q = foldForSearch(query.trim())
  if (!q) return true
  return foldForSearch(name).includes(q)
}

/** Checks the `tagIds` list of a page's tags and drops duplicates. */
export function parseTagIds(value: unknown): ParseResult<{ ids: string[] }> {
  if (!Array.isArray(value)) return { ok: false, error: INVALID_REQUEST }
  const ids: string[] = []
  const seen = new Set<string>()
  for (const id of value) {
    if (typeof id !== "string" || id.length === 0 || id.length > MAX_ID_LENGTH) {
      return { ok: false, error: INVALID_REQUEST }
    }
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  if (ids.length > MAX_TAGS_PER_PAGE) {
    return {
      ok: false,
      error: `Bir sayfaya en fazla ${MAX_TAGS_PER_PAGE} etiket ekleyebilirsin.`,
    }
  }
  return { ok: true, ids }
}
