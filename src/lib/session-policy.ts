// Session rules shared by the server (token lifetime, renewal) and the client
// (expired-session flag, post-login redirect). Pure functions only, so the
// module is safe to import from the middleware, route handlers and components.

const DAY_SECONDS = 60 * 60 * 24

/** A session lasts this long after the last renewal. */
export const SESSION_MAX_AGE_SECONDS = 12 * DAY_SECONDS

/**
 * Renewal stops this long after the password was last entered. From then on
 * the current token simply runs out, so even a session that is used every day
 * (or a copied cookie) asks for the password again at some point.
 */
export const SESSION_ABSOLUTE_MAX_SECONDS = 90 * DAY_SECONDS

/** A valid token older than this is replaced on the next user-driven request. */
export const SESSION_RENEW_AFTER_SECONDS = DAY_SECONDS

/**
 * Header sent by background polls (editor sync, session check, invitation
 * list). Requests carrying it never renew the session, so a tab left open does
 * not keep a session alive forever.
 */
export const BACKGROUND_REQUEST_HEADER = "x-kotion-background"

export const DEFAULT_AFTER_LOGIN_PATH = "/documents"

/**
 * Sliding expiry: renew once the token is older than the renewal threshold,
 * unless the sign-in itself is older than the absolute limit.
 */
export function shouldRenewSession(
  issuedAtSeconds: number | undefined,
  nowSeconds: number,
  startedAtSeconds: number | undefined = issuedAtSeconds
): boolean {
  if (typeof issuedAtSeconds !== "number") return false
  if (
    typeof startedAtSeconds === "number" &&
    nowSeconds - startedAtSeconds > SESSION_ABSOLUTE_MAX_SECONDS
  ) {
    return false
  }
  return nowSeconds - issuedAtSeconds > SESSION_RENEW_AFTER_SECONDS
}

export type SessionCheckOutcome = "valid" | "expired" | "other-user" | "unknown"

/**
 * Interprets the answer of GET /api/auth/me for a tab that was loaded for
 * `expectedUserId`.
 * - expired:    the server no longer accepts the session.
 * - valid:      the same user is signed in.
 * - other-user: someone else signed in in this browser; the tab shows the
 *               wrong account and must start over.
 * - unknown:    server or proxy error; nothing can be concluded.
 */
export function sessionCheckOutcome(
  status: number,
  body: unknown,
  expectedUserId: string
): SessionCheckOutcome {
  if (status === 401) return "expired"
  if (status < 200 || status >= 300) return "unknown"

  const id = (body as { user?: { id?: unknown } } | null)?.user?.id
  if (typeof id !== "string") return "unknown"
  return id === expectedUserId ? "valid" : "other-user"
}

/**
 * Validates a post-login redirect target. Only same-origin application paths
 * are accepted; anything else falls back to the default landing page.
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return DEFAULT_AFTER_LOGIN_PATH
  // Must be an absolute path on this origin: no scheme, no protocol-relative
  // "//host", no backslash tricks, no control characters.
  if (!value.startsWith("/") || value.startsWith("//")) {
    return DEFAULT_AFTER_LOGIN_PATH
  }
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return DEFAULT_AFTER_LOGIN_PATH

  // Resolve the value the way a browser would, so dot segments ("/a/../api")
  // and encoded dots cannot smuggle a blocked route past the checks below.
  const base = "http://kotion.invalid"
  let url: URL
  try {
    url = new URL(value, base)
  } catch {
    return DEFAULT_AFTER_LOGIN_PATH
  }
  if (url.origin !== base) return DEFAULT_AFTER_LOGIN_PATH

  const blocked = ["/login", "/register", "/api"]
  if (blocked.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) {
    return DEFAULT_AFTER_LOGIN_PATH
  }
  return `${url.pathname}${url.search}${url.hash}`
}
