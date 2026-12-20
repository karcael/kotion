import { describe, expect, it } from "vitest"
import { displayTitle, UNTITLED } from "./page-title"

describe("displayTitle", () => {
  it("returns the title when there is one", () => {
    expect(displayTitle("Toplantı Notları")).toBe("Toplantı Notları")
  })

  it("falls back for a missing, empty or blank title", () => {
    expect(displayTitle(null)).toBe(UNTITLED)
    expect(displayTitle(undefined)).toBe(UNTITLED)
    expect(displayTitle("")).toBe(UNTITLED)
    expect(displayTitle("   ")).toBe(UNTITLED)
  })

  it("trims surrounding spaces", () => {
    expect(displayTitle("  Plan  ")).toBe("Plan")
  })
})
