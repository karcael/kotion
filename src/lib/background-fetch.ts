import { BACKGROUND_REQUEST_HEADER } from "./session-policy"

/**
 * fetch() for timers and polls that run without the user doing anything.
 * The marker header tells the middleware not to renew the session for these
 * requests, so only real activity keeps a session alive.
 */
export function backgroundFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set(BACKGROUND_REQUEST_HEADER, "1")
  return fetch(input, { ...init, headers })
}
