// Text folding for search: upper and lower case, and Turkish letters and
// their ASCII look-alikes, all compare equal ("IŞIK", "ışık" and "isik").
// The same folding is applied in SQL (see SQL_FOLD_FROM / SQL_FOLD_TO), so a
// row found by the database is also found by the snippet builder.

const FOLD: Record<string, string> = {
  İ: "i", I: "i", ı: "i",
  Ş: "s", ş: "s",
  Ğ: "g", ğ: "g",
  Ü: "u", ü: "u",
  Ö: "o", ö: "o",
  Ç: "c", ç: "c",
}

/** Characters replaced in SQL with translate(), position by position. */
export const SQL_FOLD_FROM = Object.keys(FOLD).join("")
export const SQL_FOLD_TO = Object.values(FOLD).join("")

/**
 * Folds text for comparison. Every character maps to a string of the same
 * length, so an index found in the folded text is valid in the original.
 */
export function foldForSearch(text: string): string {
  let out = ""
  for (const ch of text) {
    const mapped = FOLD[ch]
    if (mapped !== undefined) {
      out += mapped
      continue
    }
    const lower = ch.toLowerCase()
    out += lower.length === ch.length ? lower : ch
  }
  return out
}

/** Escapes the LIKE wildcards so user input only matches literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}
