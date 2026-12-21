/**
 * Whether a page update changes what the page says: its title or its
 * content. Reordering, favouriting, trashing, the icon, the cover and the
 * outline switch are not edits, so "recent pages" follows real edits only.
 *
 * `current` is the page as stored; `update` is the request body.
 */
export function isPageEdit(
  current: { title: string; content: unknown },
  update: Record<string, unknown>
): boolean {
  if (typeof update.title === "string" && update.title !== current.title) {
    return true
  }
  if ("content" in update && !jsonEqual(update.content ?? null, current.content ?? null)) {
    return true
  }
  return false
}

/**
 * Structural equality of two JSON values. Object keys are compared without
 * regard to order, because PostgreSQL `jsonb` returns them in its own order;
 * array order matters.
 */
function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => jsonEqual(item, b[i]))
  }
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left).filter((key) => left[key] !== undefined)
  const rightKeys = Object.keys(right).filter((key) => right[key] !== undefined)
  if (keys.length !== rightKeys.length) return false
  return keys.every((key) => jsonEqual(left[key], right[key]))
}
