// Session token and cookie helpers. This module depends only on `jose`, so it
// can be imported from the proxy as well as from route handlers. Anything
// that needs the database lives in `auth.ts`.
import { SignJWT, jwtVerify } from "jose"
import { getJwtSecret } from "./jwt-secret"
import { SESSION_MAX_AGE_SECONDS } from "./session-policy"

export const AUTH_COOKIE_NAME = "kotion-token"

export interface SessionPayload {
  userId: string
  email: string
  /** Issued-at time in seconds since the epoch. */
  iat?: number
  /**
   * When the password was last entered, in seconds since the epoch. Carried
   * over unchanged when a token is renewed, so renewal can be cut off after
   * SESSION_ABSOLUTE_MAX_SECONDS.
   */
  startedAt?: number
  /**
   * Id of the Session record this token belongs to. Missing on tokens issued
   * before v1.7.0.
   */
  sessionId?: string
}

/**
 * Signs a session token. Pass `startedAt` when renewing an existing session;
 * leave it out for a fresh sign-in. `sessionId` names the Session record and
 * must be carried over on renewal.
 */
export async function signSessionToken(
  userId: string,
  email: string,
  startedAt: number = Math.floor(Date.now() / 1000),
  sessionId?: string
) {
  return new SignJWT({
    userId,
    email,
    sst: startedAt,
    ...(sessionId ? { sid: sessionId } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret())
}

/** Returns the payload of a valid token, or null if it is invalid or expired. */
export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    })
    if (typeof payload.userId !== "string" || typeof payload.email !== "string") {
      return null
    }
    return {
      userId: payload.userId,
      email: payload.email,
      iat: payload.iat,
      // Tokens issued before v1.5.1 have no start claim; their own issue time
      // is the sign-in time, because they were never renewed.
      startedAt: typeof payload.sst === "number" ? payload.sst : payload.iat,
      sessionId: typeof payload.sid === "string" ? payload.sid : undefined,
    }
  } catch {
    return null
  }
}

// Attributes shared by the cookie that sets the session and the one that
// clears it. Browsers only replace a cookie when these match.
const baseCookieOptions = () => ({
  name: AUTH_COOKIE_NAME,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
})

export function sessionCookieOptions(token: string) {
  return {
    ...baseCookieOptions(),
    value: token,
    maxAge: SESSION_MAX_AGE_SECONDS,
  }
}

export function clearedSessionCookieOptions() {
  return { ...baseCookieOptions(), value: "", maxAge: 0 }
}
