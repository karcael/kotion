import { describe, expect, it } from "vitest"
import { describeUserAgent, sessionVerdict } from "./session-rules"

describe("sessionVerdict", () => {
  it("accepts a token whose session record exists", () => {
    expect(sessionVerdict({ sessionId: "s1", recordExists: true })).toBe("valid")
  })

  it("rejects a token whose session record is gone", () => {
    expect(sessionVerdict({ sessionId: "s1", recordExists: false })).toBe("revoked")
  })

  it("rejects a token that names no session record", () => {
    expect(sessionVerdict({ recordExists: false })).toBe("revoked")
    expect(sessionVerdict({ sessionId: "", recordExists: true })).toBe("revoked")
  })
})

describe("describeUserAgent", () => {
  it("names the device and the browser", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36"
      )
    ).toBe("Mac, Chrome")
    expect(
      describeUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe("iPhone, Safari")
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"
      )
    ).toBe("Windows, Edge")
    expect(
      describeUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0")
    ).toBe("Linux, Firefox")
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"
      )
    ).toBe("Android, Chrome")
  })

  it("falls back for an empty or unknown value", () => {
    expect(describeUserAgent(null)).toBe("Bilinmeyen Cihaz")
    expect(describeUserAgent("curl/8.7.1")).toBe("Bilinmeyen Cihaz")
  })
})
