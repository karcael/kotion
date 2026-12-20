import { useSession } from "@/stores/use-session"
import { backgroundFetch } from "./background-fetch"
import {
  DEFAULT_AFTER_LOGIN_PATH,
  sessionCheckOutcome,
  type SessionCheckOutcome,
} from "./session-policy"

let inFlight: Promise<SessionCheckOutcome> | null = null

async function runCheck(): Promise<SessionCheckOutcome> {
  const { userId, setSessionExpired } = useSession.getState()
  if (!userId) return "unknown"

  try {
    const res = await backgroundFetch("/api/auth/me")
    const body = res.ok ? await res.json().catch(() => null) : null
    const outcome = sessionCheckOutcome(res.status, body, userId)

    if (outcome === "other-user") {
      // Another account signed in in this browser. Everything on screen
      // belongs to the previous user, so start over with a clean load.
      window.location.assign(DEFAULT_AFTER_LOGIN_PATH)
    } else if (outcome === "expired") {
      setSessionExpired(true)
    } else if (outcome === "valid") {
      setSessionExpired(false)
    }
    return outcome
  } catch {
    // Network error: nothing can be concluded, keep the current state.
    return "unknown"
  }
}

/**
 * Asks the server whether this tab's session is still valid and updates the
 * expired flag in both directions. Concurrent calls share one request.
 */
export function checkSession(): Promise<SessionCheckOutcome> {
  if (!inFlight) {
    inFlight = runCheck().finally(() => {
      inFlight = null
    })
  }
  return inFlight
}

/**
 * Call when an API request came back 401. The flag is not raised directly:
 * a 401 can belong to a request that was sent before the user signed in
 * again, and raising it then would reopen the sign-in dialog for no reason.
 * The session is re-checked instead and the flag follows the answer.
 */
export function reportUnauthorized(): Promise<SessionCheckOutcome> {
  return checkSession()
}
