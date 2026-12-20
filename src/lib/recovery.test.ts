import { describe, it, expect } from "vitest"
import {
  decideRecovery,
  parseRecovery,
  recoveryKey,
  serializeRecovery,
} from "./recovery"

const content = { type: "doc", content: [{ type: "paragraph" }] }

const record = {
  content,
  userId: "user-1",
  savedAt: "2026-12-20T10:00:00.000Z",
  baseUpdatedAt: "2026-12-20T09:00:00.000Z",
}

describe("recoveryKey", () => {
  it("is scoped to the document", () => {
    expect(recoveryKey("doc-1")).toBe("kotion-recovery-doc-1")
  })
})

describe("parseRecovery", () => {
  it("round-trips a serialized record", () => {
    expect(parseRecovery(serializeRecovery(record))).toEqual(record)
  })

  it("returns null when nothing is stored", () => {
    expect(parseRecovery(null)).toBeNull()
  })

  it("returns null for corrupt JSON", () => {
    expect(parseRecovery("{not json")).toBeNull()
  })

  it("treats a pre-1.5.1 copy (bare content) as a record of unknown origin", () => {
    expect(parseRecovery(JSON.stringify(content))).toEqual({
      content,
      userId: null,
      savedAt: null,
      baseUpdatedAt: null,
    })
  })
})

describe("decideRecovery", () => {
  it("applies the copy when the server version has not changed since", () => {
    expect(
      decideRecovery(record, {
        userId: "user-1",
        serverUpdatedAt: "2026-12-20T09:00:00.000Z",
      })
    ).toBe("apply")
  })

  it("asks when the server version is newer than the one the copy was based on", () => {
    expect(
      decideRecovery(record, {
        userId: "user-1",
        serverUpdatedAt: "2026-12-21T08:00:00.000Z",
      })
    ).toBe("ask")
  })

  it("discards a copy that belongs to another user", () => {
    expect(
      decideRecovery(record, {
        userId: "user-2",
        serverUpdatedAt: "2026-12-20T09:00:00.000Z",
      })
    ).toBe("discard")
  })

  it("asks for a copy of unknown origin instead of applying it silently", () => {
    const legacy = parseRecovery(JSON.stringify(content))!
    expect(
      decideRecovery(legacy, {
        userId: "user-1",
        serverUpdatedAt: "2026-12-20T09:00:00.000Z",
      })
    ).toBe("ask")
  })

  it("asks when the server timestamp cannot be compared", () => {
    expect(
      decideRecovery(record, { userId: "user-1", serverUpdatedAt: "garbage" })
    ).toBe("ask")
  })
})
