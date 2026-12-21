import { describe, it, expect } from "vitest"
import { common, createLowlight } from "lowlight"
import {
  CODE_LANGUAGES,
  codeLanguageLabel,
  filterCodeLanguages,
} from "./code-languages"

describe("CODE_LANGUAGES", () => {
  it("offers only languages the highlighter knows", () => {
    const lowlight = createLowlight(common)
    for (const language of CODE_LANGUAGES) {
      expect(lowlight.registered(language.value), language.value).toBe(true)
    }
  })

  it("has no duplicate values", () => {
    const values = CODE_LANGUAGES.map((l) => l.value)
    expect(new Set(values).size).toBe(values.length)
  })
})

describe("codeLanguageLabel", () => {
  it("names the automatic choice", () => {
    expect(codeLanguageLabel(null)).toBe("Otomatik")
    expect(codeLanguageLabel("")).toBe("Otomatik")
  })

  it("uses the list's label", () => {
    expect(codeLanguageLabel("typescript")).toBe("TypeScript")
    expect(codeLanguageLabel("html")).toBe("HTML")
  })

  it("shows a value from an older list as it is stored", () => {
    expect(codeLanguageLabel("dockerfile")).toBe("dockerfile")
  })
})

describe("filterCodeLanguages", () => {
  it("returns every language for an empty query", () => {
    expect(filterCodeLanguages("  ")).toHaveLength(CODE_LANGUAGES.length)
  })

  it("matches names, values and common short names", () => {
    const values = (q: string) => filterCodeLanguages(q).map((l) => l.value)
    expect(values("type")).toContain("typescript")
    expect(values("js")).toContain("javascript")
    expect(values("c#")).toEqual(["csharp"])
    expect(values("yml")).toEqual(["yaml"])
  })

  it("ignores case and Turkish letters", () => {
    const values = (q: string) => filterCodeLanguages(q).map((l) => l.value)
    expect(values("düz")).toEqual(["plaintext"])
    expect(values("DUZ METIN")).toEqual(["plaintext"])
  })

  it("lists names that start with the query first", () => {
    expect(filterCodeLanguages("s")[0].label.toLowerCase().startsWith("s")).toBe(true)
  })
})
