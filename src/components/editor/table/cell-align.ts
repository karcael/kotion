/**
 * Cell alignment attributes shared by table cells and header cells.
 *
 * Stored documents already carry `textAlign` and `verticalAlign` on their
 * cells, so the names and defaults must stay as they are.
 */

export type CellAlign = "left" | "center" | "right"
export type CellVerticalAlign = "top" | "middle" | "bottom"

const ALIGNS: readonly CellAlign[] = ["left", "center", "right"]
const VERTICAL_ALIGNS: readonly CellVerticalAlign[] = ["top", "middle", "bottom"]

/** Interface label of each alignment, as the column menu shows it. */
export const ALIGN_LABEL: Record<CellAlign, string> = {
  left: "Sola",
  center: "Ortaya",
  right: "Sağa",
}

/** The alignment that follows `align` when the column menu cycles it. */
export function nextAlign(align: CellAlign): CellAlign {
  return ALIGNS[(ALIGNS.indexOf(align) + 1) % ALIGNS.length]
}

export function isCellAlign(value: unknown): value is CellAlign {
  return ALIGNS.includes(value as CellAlign)
}

function readAlign(element: HTMLElement): CellAlign {
  const value = element.style.textAlign
  return isCellAlign(value) ? value : "left"
}

function readVerticalAlign(element: HTMLElement): CellVerticalAlign {
  const value = element.style.verticalAlign as CellVerticalAlign
  return VERTICAL_ALIGNS.includes(value) ? value : "top"
}

export function cellAlignAttributes() {
  return {
    textAlign: {
      default: "left" as CellAlign,
      parseHTML: (element: HTMLElement) => readAlign(element),
      renderHTML: (attributes: Record<string, unknown>) => {
        const align = attributes.textAlign
        if (!isCellAlign(align) || align === "left") return {}
        // Right-aligned cells usually hold numbers: tabular figures keep the
        // digits of every row under one another.
        if (align === "right") {
          return { style: "text-align: right; font-variant-numeric: tabular-nums" }
        }
        return { style: `text-align: ${align}` }
      },
    },
    verticalAlign: {
      default: "top" as CellVerticalAlign,
      parseHTML: (element: HTMLElement) => readVerticalAlign(element),
      renderHTML: (attributes: Record<string, unknown>) => {
        const value = attributes.verticalAlign
        if (value === "top" || !VERTICAL_ALIGNS.includes(value as CellVerticalAlign)) {
          return {}
        }
        return { style: `vertical-align: ${value}` }
      },
    },
  }
}
