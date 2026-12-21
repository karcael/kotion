import { describe, it, expect } from "vitest"
import {
  columnsTemplate,
  normalizeColumnWidths,
  resizeColumnPair,
  widthsFromPixels,
} from "./column-widths"

describe("normalizeColumnWidths", () => {
  it("keeps stored percentages that already add up to 100", () => {
    expect(normalizeColumnWidths([30, 70], 2)).toEqual([30, 70])
  })

  it("scales relative weights to percentages", () => {
    expect(normalizeColumnWidths([1, 1], 2)).toEqual([50, 50])
    expect(normalizeColumnWidths([1, 3], 2)).toEqual([25, 75])
  })

  it("rejects values that do not describe the columns", () => {
    expect(normalizeColumnWidths(null, 2)).toBeNull()
    expect(normalizeColumnWidths("30,70", 2)).toBeNull()
    expect(normalizeColumnWidths([30, 70], 3)).toBeNull()
    expect(normalizeColumnWidths([30, 0], 2)).toBeNull()
    expect(normalizeColumnWidths([30, Number.NaN], 2)).toBeNull()
    expect(normalizeColumnWidths([30, "70"], 2)).toBeNull()
  })
})

describe("columnsTemplate", () => {
  it("shares the row equally without stored widths", () => {
    expect(columnsTemplate(null, 3)).toBe("repeat(3, minmax(0, 1fr))")
  })

  it("turns stored widths into fractions of the space left after the gaps", () => {
    const template = columnsTemplate([30, 70], 2)
    expect(template).toBe("minmax(0, 30fr) minmax(0, 70fr)")
    // Percentages plus the grid gap were wider than the text column.
    expect(template).not.toContain("%")
  })

  it("renders old documents with stored percentages in the same ratio", () => {
    expect(columnsTemplate([33.3, 33.3, 33.4], 3)).toBe(
      "minmax(0, 33.3fr) minmax(0, 33.3fr) minmax(0, 33.4fr)"
    )
  })

  it("falls back to equal columns when the stored widths do not fit", () => {
    expect(columnsTemplate([50, 50], 3)).toBe("repeat(3, minmax(0, 1fr))")
  })
})

describe("widthsFromPixels", () => {
  it("measures each column as a share of all columns, gaps excluded", () => {
    expect(widthsFromPixels([300, 700])).toEqual([30, 70])
  })

  it("returns null when nothing could be measured", () => {
    expect(widthsFromPixels([0, 0])).toBeNull()
    expect(widthsFromPixels([])).toBeNull()
  })
})

describe("resizeColumnPair", () => {
  it("moves width from one neighbour to the other", () => {
    expect(resizeColumnPair([50, 50], 0, 100, 1000)).toEqual([60, 40])
  })

  it("leaves the other columns alone", () => {
    expect(resizeColumnPair([25, 25, 50], 1, 50, 1000)).toEqual([25, 30, 45])
  })

  it("keeps both neighbours at the minimum width or wider", () => {
    expect(resizeColumnPair([50, 50], 0, 900, 1000)).toEqual([90, 10])
    expect(resizeColumnPair([50, 50], 0, -900, 1000)).toEqual([10, 90])
  })

  it("ignores an unusable measurement", () => {
    expect(resizeColumnPair([50, 50], 0, 100, 0)).toEqual([50, 50])
  })
})
