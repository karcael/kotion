import { describe, it, expect } from "vitest"
import {
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  highlightColorAttributes,
  isSafeCssColor,
  paletteKey,
  textColorAttributes,
} from "./text-colors"

describe("palette", () => {
  it("has the five colours of the approved design in each row", () => {
    expect(TEXT_COLORS.map((c) => c.label)).toEqual(["Gri", "Mavi", "Yeşil", "Turuncu", "Kırmızı"])
    expect(HIGHLIGHT_COLORS.map((c) => c.label)).toEqual(["Sarı", "Mavi", "Yeşil", "Pembe", "Kırmızı"])
    expect(TEXT_COLORS.find((c) => c.key === "blue")?.light).toBe("#1a6ec0")
    expect(HIGHLIGHT_COLORS.find((c) => c.key === "yellow")?.light).toBe("#fbf0d9")
  })
})

describe("paletteKey", () => {
  it("accepts a key or the light value of a palette colour", () => {
    expect(paletteKey(TEXT_COLORS, "blue")).toBe("blue")
    expect(paletteKey(TEXT_COLORS, "#1A6EC0")).toBe("blue")
    expect(paletteKey(HIGHLIGHT_COLORS, "#fbf0d9")).toBe("yellow")
  })

  it("returns null for anything else", () => {
    expect(paletteKey(TEXT_COLORS, "#123456")).toBeNull()
    expect(paletteKey(TEXT_COLORS, "yellow")).toBeNull()
    expect(paletteKey(TEXT_COLORS, null)).toBeNull()
    expect(paletteKey(TEXT_COLORS, 42)).toBeNull()
  })
})

describe("isSafeCssColor", () => {
  it("accepts colour values", () => {
    for (const v of ["#fff", "#1a6ec0", "#1a6ec0cc", "red", "rgb(1, 2, 3)", "rgba(1,2,3,.5)", "hsl(210 50% 40%)"]) {
      expect(isSafeCssColor(v)).toBe(true)
    }
  })

  it("rejects values that could add other declarations", () => {
    for (const v of [
      "red; position: fixed",
      "url(https://x.test/a.png)",
      "expression(alert(1))",
      "red}body{display:none",
      "",
      "var(--x)",
    ]) {
      expect(isSafeCssColor(v)).toBe(false)
    }
  })
})

describe("textColorAttributes", () => {
  it("writes the light value inline and the dark value for the dark theme", () => {
    expect(textColorAttributes("blue")).toEqual({
      "data-text-color": "blue",
      style: "color: #1a6ec0; --text-color-dark: #74b3e8",
    })
  })

  it("keeps a safe colour from pasted content as it is", () => {
    expect(textColorAttributes("rgb(10, 20, 30)")).toEqual({ style: "color: rgb(10, 20, 30)" })
  })

  it("drops an empty or unsafe value", () => {
    expect(textColorAttributes(null)).toEqual({})
    expect(textColorAttributes("red; background: url(x)")).toEqual({})
  })
})

describe("highlightColorAttributes", () => {
  it("writes the light background inline and the dark one for the dark theme", () => {
    expect(highlightColorAttributes("yellow")).toEqual({
      "data-color": "yellow",
      style: "background-color: #fbf0d9; color: inherit; --highlight-dark: #4a3f1f",
    })
  })

  it("keeps a safe colour from older content", () => {
    expect(highlightColorAttributes("#ffff00")).toEqual({
      "data-color": "#ffff00",
      style: "background-color: #ffff00; color: inherit; --highlight-dark: #ffff00",
    })
  })

  it("drops an empty or unsafe value", () => {
    expect(highlightColorAttributes(undefined)).toEqual({})
    expect(highlightColorAttributes("x;}")).toEqual({})
  })
})
