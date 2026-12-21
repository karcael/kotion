import { describe, expect, it } from "vitest"
import { naturalTableWidth, nextTableLayout, placeWideTable, toTableLayout } from "./table-width"

const column = { left: 400, right: 1100 } // 700 wide text column
const area = { left: 32, right: 1468 } // 1436 usable

describe("toTableLayout", () => {
  it("keeps known values and falls back to auto", () => {
    expect(toTableLayout("wide")).toBe("wide")
    expect(toTableLayout("column")).toBe("column")
    expect(toTableLayout("auto")).toBe("auto")
    expect(toTableLayout("huge")).toBe("auto")
    expect(toTableLayout(null)).toBe("auto")
    expect(toTableLayout({})).toBe("auto")
  })
})

describe("nextTableLayout", () => {
  it("cycles auto, wide, column", () => {
    expect(nextTableLayout("auto")).toBe("wide")
    expect(nextTableLayout("wide")).toBe("column")
    expect(nextTableLayout("column")).toBe("auto")
  })
})

describe("naturalTableWidth", () => {
  it("adds set widths and uses the minimum for unset columns", () => {
    expect(
      naturalTableWidth(
        [
          { colspan: 1, colwidth: [200] },
          { colspan: 1, colwidth: null },
          { colspan: 2, colwidth: [150, 0] },
        ],
        120
      )
    ).toBe(200 + 120 + 150 + 120)
  })

  it("counts a column stored narrower than the minimum at the minimum", () => {
    // The table view never draws a column below the minimum width, so a
    // table of narrow columns needs more room than the stored widths add up to.
    expect(
      naturalTableWidth(
        [
          { colspan: 1, colwidth: [108] },
          { colspan: 1, colwidth: [95] },
          { colspan: 1, colwidth: [169] },
        ],
        120
      )
    ).toBe(120 + 120 + 169)
  })

  it("survives malformed cells", () => {
    expect(naturalTableWidth([{ colspan: 0, colwidth: [NaN] }, { colspan: 1, colwidth: [-5] }], 120)).toBe(240)
    expect(naturalTableWidth([], 120)).toBe(0)
  })
})

describe("placeWideTable", () => {
  it("leaves a table that fits the text column alone", () => {
    expect(placeWideTable({ layout: "auto", need: 700, column, area })).toBeNull()
    expect(placeWideTable({ layout: "auto", need: 400, column, area })).toBeNull()
  })

  it("widens an automatic table just enough, centred on the text column", () => {
    expect(placeWideTable({ layout: "auto", need: 900, column, area })).toEqual({ width: 900, offset: -100 })
  })

  it("stops at the usable area and scrolls beyond it", () => {
    expect(placeWideTable({ layout: "auto", need: 3000, column, area })).toEqual({ width: 1436, offset: 32 - 400 })
  })

  it("keeps the table inside the area when the column is off centre", () => {
    // An outline rail on the right: the area ends close to the column.
    const narrow = { left: 32, right: 1150 }
    expect(placeWideTable({ layout: "auto", need: 1000, column, area: narrow })).toEqual({ width: 1000, offset: 150 - 400 })
  })

  it("fills the area in wide mode whatever the table needs", () => {
    expect(placeWideTable({ layout: "wide", need: 300, column, area })).toEqual({ width: 1436, offset: -368 })
  })

  it("never widens in column mode", () => {
    expect(placeWideTable({ layout: "column", need: 3000, column, area })).toBeNull()
  })

  it("does nothing when the area is no wider than the column", () => {
    expect(placeWideTable({ layout: "wide", need: 3000, column, area: { left: 400, right: 1100 } })).toBeNull()
    expect(placeWideTable({ layout: "auto", need: 3000, column, area: { left: 420, right: 1000 } })).toBeNull()
  })
})
