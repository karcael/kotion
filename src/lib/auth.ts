import { cookies } from "next/headers"
import { prisma } from "./prisma"
import {
  AUTH_COOKIE_NAME,
  sessionCookieOptions,
  signSessionToken,
  verifySessionToken,
} from "./session-token"
import { sessionVerdict } from "./session-rules"
import { SESSION_MAX_AGE_SECONDS } from "./session-policy"

export { AUTH_COOKIE_NAME }

export const verifyToken = verifySessionToken
export const getAuthCookieOptions = sessionCookieOptions

// The record's "last seen" time is written at most this often.
const TOUCH_AFTER_MS = 10 * 60 * 1000
// A record not seen for longer than a token can live belongs to a dead session.
const STALE_AFTER_MS = (SESSION_MAX_AGE_SECONDS + 24 * 60 * 60) * 1000

export interface SessionContext {
  user: { id: string; name: string; email: string; image: string | null }
  /** Id of this browser's Session record. */
  sessionId: string
  /** Sign-in time in seconds since the epoch. */
  startedAt?: number
}

/**
 * Resolves the signed-in user and the session behind the request, or null.
 * A correctly signed token is not enough: its session must not have been
 * signed out from another device (see sessionVerdict).
 */
export async function getSessionContext(): Promise<SessionContext | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value
  if (!token) return null

  const payload = await verifySessionToken(token)
  if (!payload) return null

  const [user, record] = await Promise.all([
    prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
      },
    }),
    payload.sessionId
      ? prisma.session.findFirst({
          where: { id: payload.sessionId, userId: payload.userId },
          select: { id: true, lastSeenAt: true },
        })
      : null,
  ])
  if (!user) return null

  const verdict = sessionVerdict({
    sessionId: payload.sessionId,
    recordExists: record !== null,
  })
  if (verdict !== "valid" || !payload.sessionId) return null

  if (record && Date.now() - record.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
    // Best effort: a failed timestamp update must not fail the request.
    void prisma.session
      .updateMany({ where: { id: record.id }, data: { lastSeenAt: new Date() } })
      .catch((error) => console.error("Failed to touch session:", error))
  }

  return {
    user: { id: user.id, name: user.name, email: user.email, image: user.image },
    sessionId: payload.sessionId,
    startedAt: payload.startedAt,
  }
}

/** Resolves the signed-in user from the session cookie, or null. */
export async function getSession() {
  return (await getSessionContext())?.user ?? null
}

type SessionWriter = Pick<typeof prisma, "session">

/**
 * Creates the Session record for a browser and returns the token that names
 * it. Pass a transaction client as `db` to create the record together with
 * other changes, and `startedAt` to keep an existing sign-in time.
 */
export async function startSession(
  user: { id: string; email: string },
  request: Request,
  options: { startedAt?: number; db?: SessionWriter } = {}
) {
  const db = options.db ?? prisma
  const record = await db.session.create({
    data: {
      userId: user.id,
      userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    },
    select: { id: true },
  })
  if (!options.db) {
    // Drop this user's records that no token can still refer to.
    void prisma.session
      .deleteMany({
        where: {
          userId: user.id,
          lastSeenAt: { lt: new Date(Date.now() - STALE_AFTER_MS) },
        },
      })
      .catch((error) => console.error("Failed to prune sessions:", error))
  }

  return {
    token: await signSessionToken(user.id, user.email, options.startedAt, record.id),
    sessionId: record.id,
  }
}
