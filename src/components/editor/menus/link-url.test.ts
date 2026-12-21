import { describe, it, expect } from "vitest"
import { normalizeLinkUrl } from "./link-url"

describe("normalizeLinkUrl", () => {
  it("adds https to an address without a scheme", () => {
    expect(normalizeLinkUrl("ornek.com")).toEqual({ ok: true, href: "https://ornek.com" })
    expect(normalizeLinkUrl("  www.ornek.com/yol?a=1#b  ")).toEqual({
      ok: true,
      href: "https://www.ornek.com/yol?a=1#b",
    })
    expect(normalizeLinkUrl("//ornek.com/x")).toEqual({ ok: true, href: "https://ornek.com/x" })
  })

  it("treats a host with a port as an address, not a scheme", () => {
    expect(normalizeLinkUrl("localhost:3000")).toEqual({ ok: true, href: "https://localhost:3000" })
    expect(normalizeLinkUrl("ornek.com:8080/a")).toEqual({
      ok: true,
      href: "https://ornek.com:8080/a",
    })
  })

  it("keeps http, https and mailto addresses as written", () => {
    for (const href of [
      "http://ornek.com",
      "https://ornek.com/a/b",
      "HTTPS://Ornek.com",
      "mailto:ali@ornek.com",
      "https://192.168.1.10:8080",
    ]) {
      expect(normalizeLinkUrl(href)).toEqual({ ok: true, href })
    }
  })

  it("turns an e-mail address into a mailto link", () => {
    expect(normalizeLinkUrl("ali@ornek.com")).toEqual({ ok: true, href: "mailto:ali@ornek.com" })
  })

  it("rejects other schemes", () => {
    for (const input of [
      "javascript:alert(1)",
      "JavaScript:alert(document.cookie)",
      " javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "ftp://ornek.com",
      "tel:+905551112233",
    ]) {
      expect(normalizeLinkUrl(input)).toEqual({ ok: false, error: "protocol" })
    }
  })

  it("never accepts a disguised script address", () => {
    for (const input of ["java\tscript:alert(1)", "java\nscript:alert(1)", "javascript:1"]) {
      expect(normalizeLinkUrl(input).ok).toBe(false)
    }
  })

  it("rejects an empty address", () => {
    expect(normalizeLinkUrl("")).toEqual({ ok: false, error: "empty" })
    expect(normalizeLinkUrl("   ")).toEqual({ ok: false, error: "empty" })
  })

  it("rejects an address that is not valid", () => {
    for (const input of [
      "ornek",
      "https://",
      "http://orn ek.com",
      "mailto:",
      "https://ornek.com/a\u0000b",
    ]) {
      expect(normalizeLinkUrl(input)).toEqual({ ok: false, error: "invalid" })
    }
  })
})
