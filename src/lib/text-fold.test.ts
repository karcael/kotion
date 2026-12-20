import { describe, it, expect } from "vitest"
import { escapeLike, foldForSearch } from "./text-fold"
import { buildSnippet } from "./search-snippet"

describe("foldForSearch", () => {
  it("makes Turkish upper, lower and dotless letters comparable", () => {
    expect(foldForSearch("İstanbul IŞIK ığdır")).toBe("istanbul isik igdir")
  })
  it("lets text typed without Turkish letters match", () => {
    expect(foldForSearch("Kırmızı Çiçek Öğle")).toBe(foldForSearch("kirmizi cicek ogle"))
  })
  it("never changes the length, so positions map back to the original", () => {
    const text = "İİİ ŞĞÜÖÇ ıI ß ǅ 😀"
    expect(foldForSearch(text).length).toBe(text.length)
  })
})

describe("escapeLike", () => {
  it("turns LIKE wildcards into literals", () => {
    expect(escapeLike("100%_done\\")).toBe("100\\%\\_done\\\\")
  })
})

describe("buildSnippet with Turkish text", () => {
  it("finds an upper-case match for a lower-case query", () => {
    expect(buildSnippet("Bugün KIRMIZI bir gün", "kırmızı")).toContain("KIRMIZI")
  })
  it("keeps the match inside the window after many dotted capital letters", () => {
    const text = "İ".repeat(300) + " dolgu dolgu hedefkelime son"
    expect(buildSnippet(text, "hedefkelime")).toContain("hedefkelime")
  })
  it("finds a match typed without Turkish letters", () => {
    expect(buildSnippet("Iğdır gezisi notları", "igdir")).toContain("Iğdır")
  })
})
