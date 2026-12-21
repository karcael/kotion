import { describe, it, expect } from "vitest"
import { isSameOriginRequest } from "./request-origin"

const check = (headers: Record<string, string>) => isSameOriginRequest(new Headers(headers))

describe("isSameOriginRequest", () => {
  it("trusts Sec-Fetch-Site when the browser sends it", () => {
    expect(check({ "sec-fetch-site": "same-origin" })).toBe(true)
    for (const site of ["cross-site", "same-site", "none", ""]) {
      // A matching Origin does not overrule what the browser said.
      expect(
        check({ "sec-fetch-site": site, origin: "https://kotion.example.com", host: "kotion.example.com" }),
        site
      ).toBe(false)
    }
  })

  it("allows clients that send neither header (not a browser)", () => {
    expect(check({})).toBe(true)
    expect(check({ host: "kotion.example.com" })).toBe(true)
  })

  it("compares the Origin host with the Host header when Sec-Fetch-Site is missing", () => {
    expect(check({ origin: "https://kotion.example.com", host: "kotion.example.com" })).toBe(true)
    expect(check({ origin: "http://localhost:3000", host: "localhost:3000" })).toBe(true)
    expect(check({ origin: "https://evil.example.net", host: "kotion.example.com" })).toBe(false)
    expect(check({ origin: "https://kotion.example.com.evil.net", host: "kotion.example.com" })).toBe(
      false
    )
    // A sibling subdomain is another origin.
    expect(check({ origin: "https://notes.example.com", host: "kotion.example.com" })).toBe(false)
  })

  it("prefers the host a proxy in front reports", () => {
    // Behind the tunnel the Host header may name the internal bind address.
    expect(
      check({
        origin: "https://kotion.example.com",
        host: "localhost:3000",
        "x-forwarded-host": "kotion.example.com",
      })
    ).toBe(true)
    expect(
      check({
        origin: "https://kotion.example.com",
        host: "localhost:3000",
        "x-forwarded-host": "kotion.example.com, proxy.internal",
      })
    ).toBe(true)
    expect(
      check({
        origin: "https://evil.example.net",
        host: "localhost:3000",
        "x-forwarded-host": "kotion.example.com",
      })
    ).toBe(false)
  })

  it("treats default ports and letter case as the same host", () => {
    expect(check({ origin: "https://Kotion.Example.com", host: "kotion.example.com:443" })).toBe(true)
    expect(check({ origin: "http://kotion.example.com", host: "KOTION.example.com:80" })).toBe(true)
    expect(check({ origin: "http://kotion.example.com:3000", host: "kotion.example.com" })).toBe(false)
    expect(check({ origin: "https://kotion.example.com", host: "kotion.example.com:80" })).toBe(false)
    expect(check({ origin: "http://[::1]:3000", host: "[::1]:3000" })).toBe(true)
  })

  it("refuses an opaque, malformed or non-web Origin", () => {
    for (const origin of ["null", "", "kotion.example.com", "ftp://kotion.example.com", "https://"]) {
      expect(check({ origin, host: "kotion.example.com" }), origin).toBe(false)
    }
  })

  it("refuses when the host headers cannot be read", () => {
    expect(check({ origin: "https://kotion.example.com" })).toBe(false)
    for (const host of ["kotion.example.com/@evil.net", "evil.net@kotion.example.com", "a b", ""]) {
      expect(check({ origin: "https://kotion.example.com", host }), host).toBe(false)
    }
  })
})
