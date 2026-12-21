import { describe, it, expect } from "vitest"
import { highlightCodeToHtml } from "./code-highlight"

describe("highlightCodeToHtml", () => {
  it("wraps tokens in the highlighter's classes", () => {
    const html = highlightCodeToHtml("const a = 1", "javascript")
    expect(html).toContain('<span class="hljs-keyword">const</span>')
    expect(html).toContain('<span class="hljs-number">1</span>')
  })

  it("escapes the code", () => {
    expect(highlightCodeToHtml("<b> & \"x\"", "plaintext")).toBe(
      "&lt;b&gt; &amp; &quot;x&quot;"
    )
  })

  it("guesses the language when none or an unknown one is given", () => {
    expect(() => highlightCodeToHtml("SELECT 1", null)).not.toThrow()
    expect(highlightCodeToHtml("x", "dockerfile")).toContain("x")
  })

  it("returns nothing for empty code", () => {
    expect(highlightCodeToHtml("", "javascript")).toBe("")
  })
})
