// Column widths of the "columns" block.
//
// Widths are stored as percentages that add up to 100 and rendered as `fr`
// fractions. A fraction shares only the space left after the grid gaps, so
// explicit widths can never make the block wider than the text column (which
// percentages plus a 1rem gap did). Stored percentages from older documents
// render in the same ratio.

/** Narrowest a column can be dragged, in percent. */
export const MIN_COLUMN_WIDTH = 10

const round1 = (n: number) => Math.round(n * 10) / 10

/** Valid stored widths for `count` columns, scaled to 100; otherwise null. */
export function normalizeColumnWidths(widths: unknown, count: number): number[] | null {
  if (!Array.isArray(widths) || widths.length !== count || count === 0) return null
  if (!widths.every((w) => typeof w === "number" && Number.isFinite(w) && w > 0)) {
    return null
  }
  const total = (widths as number[]).reduce((sum, w) => sum + w, 0)
  return (widths as number[]).map((w) => round1((w / total) * 100))
}

/** `grid-template-columns` value for the block. */
export function columnsTemplate(widths: unknown, count: number): string {
  // Stored values are used as they are: they are relative, so a total that is
  // slightly off 100 changes nothing.
  const valid = normalizeColumnWidths(widths, count) && (widths as number[])
  if (!valid) return `repeat(${count}, minmax(0, 1fr))`
  return valid.map((w) => `minmax(0, ${round1(w)}fr)`).join(" ")
}

/** Each column's share of the measured column widths, gaps excluded. */
export function widthsFromPixels(pixels: number[]): number[] | null {
  const total = pixels.reduce((sum, w) => sum + w, 0)
  if (pixels.length === 0 || !(total > 0)) return null
  return pixels.map((w) => round1((w / total) * 100))
}

/**
 * Widths after the border between column `index` and `index + 1` moved by
 * `deltaPx`. `totalPx` is the width of all columns together, gaps excluded.
 */
export function resizeColumnPair(
  widths: number[],
  index: number,
  deltaPx: number,
  totalPx: number,
  minWidth: number = MIN_COLUMN_WIDTH
): number[] {
  if (!(totalPx > 0) || index < 0 || index + 1 >= widths.length) return widths
  const pair = widths[index] + widths[index + 1]
  const left = Math.min(
    Math.max(widths[index] + (deltaPx / totalPx) * 100, minWidth),
    pair - minWidth
  )
  const next = [...widths]
  next[index] = round1(left)
  next[index + 1] = round1(pair - left)
  return next
}
