/**
 * How wide a table is drawn. A table normally sits in the text column; one
 * that needs more room may reach into the free space on both sides of it.
 */

/** auto: widen only when the columns need it; wide: always; column: never. */
export type TableLayout = "auto" | "column" | "wide"

export const TABLE_LAYOUT_LABEL: Record<TableLayout, string> = {
  auto: "Otomatik",
  wide: "Tam Genişlik",
  column: "Metin Sütunu",
}

const ORDER: TableLayout[] = ["auto", "wide", "column"]

/** A stored value as a layout; anything unknown counts as auto. */
export function toTableLayout(value: unknown): TableLayout {
  return value === "wide" || value === "column" ? value : "auto"
}

export function nextTableLayout(layout: TableLayout): TableLayout {
  return ORDER[(ORDER.indexOf(layout) + 1) % ORDER.length]
}

export interface CellWidths {
  colspan: number
  colwidth: number[] | null
}

/**
 * Width the columns ask for, from the cells of the first row: the stored
 * width of each column, and `cellMinWidth` for a column that has none or
 * whose stored width is smaller, because no column is drawn narrower.
 */
export function naturalTableWidth(firstRow: CellWidths[], cellMinWidth: number): number {
  let total = 0
  for (const cell of firstRow) {
    const span = Number.isInteger(cell.colspan) && cell.colspan > 0 ? cell.colspan : 1
    for (let i = 0; i < span; i++) {
      const width = cell.colwidth?.[i]
      total +=
        typeof width === "number" && Number.isFinite(width) ? Math.max(width, cellMinWidth) : cellMinWidth
    }
  }
  return total
}

/** A horizontal stretch of the screen, in pixels. */
export interface Span {
  left: number
  right: number
}

export interface WidePlacement {
  /** Width of the table's box. */
  width: number
  /** Where its left edge goes, relative to the text column's left edge. */
  offset: number
}

/**
 * Where a table goes when it leaves the text column, or null when it stays.
 * `need` is the width its columns ask for, `column` the text column and
 * `area` the part of the page the table may use. The table is centred on
 * the text column and pushed back inside the area where it would stick out.
 */
export function placeWideTable(input: {
  layout: TableLayout
  need: number
  column: Span
  area: Span
}): WidePlacement | null {
  const { layout, need, column, area } = input
  const columnWidth = column.right - column.left
  const areaWidth = area.right - area.left
  if (layout === "column" || areaWidth <= columnWidth + 1) return null
  if (layout === "auto" && need <= columnWidth) return null

  const width = Math.round(layout === "wide" ? areaWidth : Math.min(need, areaWidth))
  const centred = (column.left + column.right) / 2 - width / 2
  const left = Math.min(Math.max(centred, area.left), area.right - width)
  return { width, offset: Math.round(left - column.left) }
}
