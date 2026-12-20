// Local recovery copy of unsaved editor content. It is written when a save
// cannot reach the server (expired session, tab closing with a failed save)
// and offered back the next time the document is opened.
//
// The copy records who wrote it and which server version it was based on, so
// it is never written over newer server content without asking.

export interface RecoveryRecord {
  content: unknown
  /** User who wrote the copy. Null for copies written before v1.5.1. */
  userId: string | null
  /** ISO timestamp of when the copy was written. */
  savedAt: string | null
  /** `updatedAt` of the server version the copy was based on. */
  baseUpdatedAt: string | null
}

export type RecoveryDecision = "apply" | "ask" | "discard"

const KEY_PREFIX = "kotion-recovery-"

export function recoveryKey(documentId: string): string {
  return `${KEY_PREFIX}${documentId}`
}

export function isRecoveryKey(key: string): boolean {
  return key.startsWith(KEY_PREFIX)
}

export function serializeRecovery(record: RecoveryRecord): string {
  return JSON.stringify({ v: 1, ...record })
}

export function parseRecovery(raw: string | null): RecoveryRecord | null {
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== "object") return null

  const value = parsed as Record<string, unknown>
  if (value.v === 1 && "content" in value) {
    return {
      content: value.content,
      userId: typeof value.userId === "string" ? value.userId : null,
      savedAt: typeof value.savedAt === "string" ? value.savedAt : null,
      baseUpdatedAt:
        typeof value.baseUpdatedAt === "string" ? value.baseUpdatedAt : null,
    }
  }

  // Before v1.5.1 the bare editor content was stored with no metadata.
  return { content: parsed, userId: null, savedAt: null, baseUpdatedAt: null }
}

/**
 * Decides what to do with a recovery copy when its document is opened.
 * - discard: it belongs to another user of this browser.
 * - apply:   the server still holds the version the copy was based on.
 * - ask:     the server changed since, or the copy's origin is unknown.
 */
export function decideRecovery(
  record: RecoveryRecord,
  current: { userId: string; serverUpdatedAt: string }
): RecoveryDecision {
  if (record.userId && record.userId !== current.userId) return "discard"
  if (!record.userId || !record.baseUpdatedAt) return "ask"

  const base = Date.parse(record.baseUpdatedAt)
  const server = Date.parse(current.serverUpdatedAt)
  if (Number.isNaN(base) || Number.isNaN(server)) return "ask"

  return server > base ? "ask" : "apply"
}

// Storage access can throw (private mode, quota, disabled storage). A missing
// recovery copy is never fatal, so failures are swallowed here.

export function readRecovery(documentId: string): RecoveryRecord | null {
  try {
    return parseRecovery(localStorage.getItem(recoveryKey(documentId)))
  } catch {
    return null
  }
}

export function writeRecovery(documentId: string, record: RecoveryRecord) {
  try {
    localStorage.setItem(recoveryKey(documentId), serializeRecovery(record))
  } catch {
    // Storage full or unavailable: nothing more can be done from here.
  }
}

export function clearRecovery(documentId: string) {
  try {
    localStorage.removeItem(recoveryKey(documentId))
  } catch {
    // Ignore: see above.
  }
}

/** Removes every recovery copy in this browser (used on sign out). */
export function clearAllRecovery() {
  try {
    Object.keys(localStorage)
      .filter(isRecoveryKey)
      .forEach((key) => localStorage.removeItem(key))
  } catch {
    // Ignore: see above.
  }
}
