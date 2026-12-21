import { describe, expect, it } from "vitest"
import { HIGHLIGHT_COLORS, TEXT_COLORS } from "@/components/editor/menus/text-colors"
import {
  MAX_TAGS_PER_PAGE,
  TAG_COLOR_KEYS,
  TAG_NAME_MAX_LENGTH,
  isTagColor,
  matchesTagQuery,
  nextTagColor,
  parseTagIds,
  parseTagName,
  sortTags,
  tagNameKey,
} from "./tag-rules"

describe("parseTagName", () => {
  it("trims and collapses inner whitespace", () => {
    expect(parseTagName("  Proje   Planı \n")).toEqual({ ok: true, name: "Proje Planı" })
  })

  it("drops control characters", () => {
    expect(parseTagName("İş\u0000\u0007 Notları")).toEqual({ ok: true, name: "İş Notları" })
  })

  it("refuses an empty name", () => {
    expect(parseTagName("   ")).toEqual({ ok: false, error: "Etiket adı boş olamaz." })
    expect(parseTagName("")).toEqual({ ok: false, error: "Etiket adı boş olamaz." })
  })

  it("refuses a value that is not text", () => {
    expect(parseTagName(42)).toEqual({ ok: false, error: "Geçersiz istek." })
    expect(parseTagName(null)).toEqual({ ok: false, error: "Geçersiz istek." })
    expect(parseTagName(["İş"])).toEqual({ ok: false, error: "Geçersiz istek." })
  })

  it("accepts exactly the maximum length, counted in characters", () => {
    const name = "ğ".repeat(TAG_NAME_MAX_LENGTH)
    expect(parseTagName(name)).toEqual({ ok: true, name })
    // Characters outside the basic plane count once each.
    const astral = "\u{1F600}".repeat(TAG_NAME_MAX_LENGTH)
    expect(parseTagName(astral)).toEqual({ ok: true, name: astral })
  })

  it("refuses a longer name", () => {
    expect(parseTagName("a".repeat(TAG_NAME_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: `Etiket adı en fazla ${TAG_NAME_MAX_LENGTH} karakter olabilir.`,
    })
  })

  it("measures the length after trimming", () => {
    const name = "a".repeat(TAG_NAME_MAX_LENGTH)
    expect(parseTagName(`   ${name}   `)).toEqual({ ok: true, name })
  })

  it("normalises composed and decomposed letters to one form", () => {
    const decomposed = "Gu\u0308zel"
    expect(parseTagName(decomposed)).toEqual({ ok: true, name: "Güzel" })
  })
})

describe("tagNameKey", () => {
  it("treats Turkish upper and lower case as the same name", () => {
    expect(tagNameKey("İş")).toBe(tagNameKey("iş"))
    expect(tagNameKey("IŞIK")).toBe(tagNameKey("ışık"))
    expect(tagNameKey("ÇĞÖŞÜ")).toBe(tagNameKey("çğöşü"))
  })

  it("keeps letters that differ in Turkish apart", () => {
    expect(tagNameKey("kaş")).not.toBe(tagNameKey("kas"))
    expect(tagNameKey("ılık")).not.toBe(tagNameKey("ilik"))
  })

  it("ignores extra whitespace and the Unicode form", () => {
    expect(tagNameKey("  Proje  Planı ")).toBe(tagNameKey("proje planı"))
    expect(tagNameKey("Gu\u0308zel")).toBe(tagNameKey("güzel"))
  })
})

describe("tag colours", () => {
  it("has eight colours", () => {
    expect(TAG_COLOR_KEYS).toHaveLength(8)
    expect(new Set(TAG_COLOR_KEYS).size).toBe(8)
  })

  it("reuses every key of the editor's colour palette", () => {
    for (const color of [...TEXT_COLORS, ...HIGHLIGHT_COLORS]) {
      expect(TAG_COLOR_KEYS).toContain(color.key)
    }
  })

  it("accepts only palette keys", () => {
    expect(isTagColor("blue")).toBe(true)
    expect(isTagColor("purple")).toBe(true)
    expect(isTagColor("#ff0000")).toBe(false)
    expect(isTagColor("Blue")).toBe(false)
    expect(isTagColor("toString")).toBe(false)
    expect(isTagColor(undefined)).toBe(false)
  })

  it("rotates through the palette", () => {
    expect(nextTagColor(0)).toBe(TAG_COLOR_KEYS[0])
    expect(nextTagColor(1)).toBe(TAG_COLOR_KEYS[1])
    expect(nextTagColor(TAG_COLOR_KEYS.length)).toBe(TAG_COLOR_KEYS[0])
    expect(nextTagColor(-3)).toBe(TAG_COLOR_KEYS[0])
    expect(nextTagColor(Number.NaN)).toBe(TAG_COLOR_KEYS[0])
  })
})

describe("sortTags", () => {
  it("sorts in Turkish alphabetical order", () => {
    const tags = ["Zeytin", "çay", "Cevap", "ışık", "İnce", "iş", "Öykü", "Okul", "şiir", "Su"].map(
      (name, i) => ({ id: String(i), name })
    )
    expect(sortTags(tags).map((t) => t.name)).toEqual([
      "Cevap",
      "çay",
      "ışık",
      "İnce",
      "iş",
      "Okul",
      "Öykü",
      "Su",
      "şiir",
      "Zeytin",
    ])
  })

  it("orders numbers by value and does not change the input", () => {
    const tags = [
      { id: "a", name: "Hafta 10" },
      { id: "b", name: "Hafta 2" },
    ]
    expect(sortTags(tags).map((t) => t.id)).toEqual(["b", "a"])
    expect(tags[0].id).toBe("a")
  })
})

describe("matchesTagQuery", () => {
  it("matches parts of the name, ignoring case and Turkish letters", () => {
    expect(matchesTagQuery("İş Planı", "plan")).toBe(true)
    expect(matchesTagQuery("İş Planı", "is")).toBe(true)
    expect(matchesTagQuery("Işık", "ISIK")).toBe(true)
    expect(matchesTagQuery("Okul", "iş")).toBe(false)
  })

  it("matches everything for an empty query", () => {
    expect(matchesTagQuery("Okul", "   ")).toBe(true)
  })
})

describe("parseTagIds", () => {
  it("accepts a list of ids and drops duplicates", () => {
    expect(parseTagIds(["a", "b", "a"])).toEqual({ ok: true, ids: ["a", "b"] })
    expect(parseTagIds([])).toEqual({ ok: true, ids: [] })
  })

  it("refuses anything that is not a list of short strings", () => {
    for (const value of [undefined, null, "a", { 0: "a" }, [1], [""], ["x".repeat(65)], [null]]) {
      expect(parseTagIds(value)).toEqual({ ok: false, error: "Geçersiz istek." })
    }
  })

  it("refuses more tags than a page can carry", () => {
    const ids = Array.from({ length: MAX_TAGS_PER_PAGE + 1 }, (_, i) => `t${i}`)
    expect(parseTagIds(ids)).toEqual({
      ok: false,
      error: `Bir sayfaya en fazla ${MAX_TAGS_PER_PAGE} etiket ekleyebilirsin.`,
    })
    expect(parseTagIds(ids.slice(1))).toEqual({ ok: true, ids: ids.slice(1) })
  })
})
