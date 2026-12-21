import { foldForSearch } from "@/lib/text-fold"

/** The searchable part of a slash menu entry. */
export interface SlashSearchable {
  title: string
  description: string
  keywords: string[]
}

/** Matched characters in the original text, end exclusive. */
export interface TextRange {
  start: number
  end: number
}

/** One search result and where the query was found in it. */
export type SlashHit<T> =
  | { item: T; field: null }
  | { item: T; field: "title" | "description"; range: TextRange }
  | { item: T; field: "keyword"; keyword: string; range: TextRange }

// Lower rank wins. Title matches first, then keywords, then descriptions.
const RANK = {
  titlePrefix: 0,
  titleWord: 1,
  keywordPrefix: 2,
  titleMiddle: 3,
  keywordMiddle: 4,
  descriptionWord: 5,
} as const

const WORD_CHAR = /[\p{L}\p{N}]/u

function isWordStart(folded: string, index: number): boolean {
  return index === 0 || !WORD_CHAR.test(folded[index - 1])
}

/**
 * Finds `foldedQuery` in `text`, preferring an occurrence at the start of a
 * word. foldForSearch keeps every character's length, so indexes in the
 * folded text are valid in the original.
 */
function locate(
  text: string,
  foldedQuery: string
): { range: TextRange; wordStart: boolean } | null {
  const folded = foldForSearch(text)
  let first = -1
  let index = folded.indexOf(foldedQuery)
  while (index !== -1) {
    if (first === -1) first = index
    if (isWordStart(folded, index)) {
      return { range: { start: index, end: index + foldedQuery.length }, wordStart: true }
    }
    index = folded.indexOf(foldedQuery, index + 1)
  }
  if (first === -1) return null
  return { range: { start: first, end: first + foldedQuery.length }, wordStart: false }
}

function bestMatch<T extends SlashSearchable>(
  item: T,
  foldedQuery: string
): { rank: number; hit: SlashHit<T> } | null {
  const title = locate(item.title, foldedQuery)
  if (title && title.wordStart) {
    const rank = title.range.start === 0 ? RANK.titlePrefix : RANK.titleWord
    return { rank, hit: { item, field: "title", range: title.range } }
  }

  let keywordHit: { rank: number; hit: SlashHit<T> } | null = null
  for (const keyword of item.keywords) {
    const found = locate(keyword, foldedQuery)
    if (!found) continue
    const rank = found.range.start === 0 ? RANK.keywordPrefix : RANK.keywordMiddle
    if (!keywordHit || rank < keywordHit.rank) {
      keywordHit = { rank, hit: { item, field: "keyword", keyword, range: found.range } }
    }
  }
  if (keywordHit && keywordHit.rank === RANK.keywordPrefix) return keywordHit

  if (title) {
    return { rank: RANK.titleMiddle, hit: { item, field: "title", range: title.range } }
  }
  if (keywordHit) return keywordHit

  const description = locate(item.description, foldedQuery)
  if (description && description.wordStart) {
    return {
      rank: RANK.descriptionWord,
      hit: { item, field: "description", range: description.range },
    }
  }
  return null
}

/**
 * Filters and orders slash menu entries for the text typed after the slash.
 * Case and Turkish letters are folded ("ıstanbul", "ISTANBUL" and "istanbul"
 * are equal). An empty query returns every entry in its original order.
 */
export function searchSlashItems<T extends SlashSearchable>(
  items: readonly T[],
  query: string
): SlashHit<T>[] {
  const foldedQuery = foldForSearch(query.trim())
  if (!foldedQuery) return items.map((item) => ({ item, field: null }))

  const ranked: { rank: number; order: number; hit: SlashHit<T> }[] = []
  items.forEach((item, order) => {
    const match = bestMatch(item, foldedQuery)
    if (match) ranked.push({ ...match, order })
  })
  ranked.sort((a, b) => a.rank - b.rank || a.order - b.order)
  return ranked.map((r) => r.hit)
}
