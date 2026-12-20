import { describe, it, expect } from "vitest"
import {
  SESSION_ABSOLUTE_MAX_SECONDS,
  SESSION_MAX_AGE_SECONDS,
  safeNextPath,
  sessionCheckOutcome,
  shouldRenewSession,
} from "./session-policy"

const DAY = 60 * 60 * 24

describe("session lifetime", () => {
  it("lasts twelve days", () => {
    expect(SESSION_MAX_AGE_SECONDS).toBe(12 * DAY)
  })
})

describe("shouldRenewSession", () => {
  const now = 1_800_000_000

  it("keeps a token issued less than a day ago", () => {
    expect(shouldRenewSession(now - DAY + 60, now)).toBe(false)
  })

  it("renews a token issued more than a day ago", () => {
    expect(shouldRenewSession(now - DAY - 60, now)).toBe(true)
  })

  it("does not renew when the issue time is unknown", () => {
    expect(shouldRenewSession(undefined, now)).toBe(false)
  })

  it("renews while the sign-in is younger than the absolute limit", () => {
    const startedAt = now - SESSION_ABSOLUTE_MAX_SECONDS + DAY
    expect(shouldRenewSession(now - 2 * DAY, now, startedAt)).toBe(true)
  })

  it("stops renewing once the sign-in is older than the absolute limit", () => {
    const startedAt = now - SESSION_ABSOLUTE_MAX_SECONDS - DAY
    expect(shouldRenewSession(now - 2 * DAY, now, startedAt)).toBe(false)
  })
})

describe("sessionCheckOutcome", () => {
  it("reports an expired session on 401", () => {
    expect(sessionCheckOutcome(401, null, "user-1")).toBe("expired")
  })

  it("reports a valid session when the same user is signed in", () => {
    expect(sessionCheckOutcome(200, { user: { id: "user-1" } }, "user-1")).toBe(
      "valid"
    )
  })

  it("reports another account when a different user is signed in", () => {
    expect(sessionCheckOutcome(200, { user: { id: "user-2" } }, "user-1")).toBe(
      "other-user"
    )
  })

  it("reports unknown on server errors and unreadable answers", () => {
    expect(sessionCheckOutcome(500, null, "user-1")).toBe("unknown")
    expect(sessionCheckOutcome(200, null, "user-1")).toBe("unknown")
  })
})

describe("safeNextPath", () => {
  it("accepts an in-app path with query and hash", () => {
    expect(safeNextPath("/documents/abc?x=1#top")).toBe("/documents/abc?x=1#top")
  })

  it("falls back when the value is missing", () => {
    expect(safeNextPath(null)).toBe("/documents")
    expect(safeNextPath("")).toBe("/documents")
  })

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.example/x")).toBe("/documents")
    expect(safeNextPath("//evil.example/x")).toBe("/documents")
    expect(safeNextPath("/\\evil.example")).toBe("/documents")
  })

  it("rejects paths that would loop back to the auth pages or the API", () => {
    expect(safeNextPath("/login")).toBe("/documents")
    expect(safeNextPath("/register?next=/x")).toBe("/documents")
    expect(safeNextPath("/api/documents")).toBe("/documents")
  })

  it("rejects paths that reach a blocked route through dot segments", () => {
    expect(safeNextPath("/documents/../api/auth/reset")).toBe("/documents")
    expect(safeNextPath("/documents/%2e%2e/login")).toBe("/documents")
  })

  it("rejects control characters", () => {
    expect(safeNextPath("/documents/\nabc")).toBe("/documents")
  })
})
