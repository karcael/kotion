import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { proxy } from "./proxy"
import { AUTH_COOKIE_NAME, signSessionToken } from "./lib/session-token"

const ORIGIN = "http://localhost:3000"
const TOKEN = "A".repeat(43)

beforeAll(() => {
  process.env.JWT_SECRET ??= "test-secret-for-proxy-tests-only-0123456789"
})

afterEach(() => {
  vi.useRealTimers()
})

/** A valid session cookie old enough to be renewed on the next request. */
async function renewableCookie(): Promise<string> {
  vi.useFakeTimers()
  vi.setSystemTime(Date.now() - 2 * 24 * 60 * 60 * 1000)
  const token = await signSessionToken("user1", "a@example.com", undefined, "session1")
  vi.useRealTimers()
  return token
}

const request = (path: string, cookie?: string) =>
  new NextRequest(`${ORIGIN}${path}`, {
    headers: cookie ? { cookie: `${AUTH_COOKIE_NAME}=${cookie}` } : {},
  })

const passedThrough = (response: Response) =>
  response.headers.get("x-middleware-next") === "1" && !response.headers.get("location")

describe("proxy and public links", () => {
  it("lets the public page through without a session", async () => {
    const response = await proxy(request(`/p/${TOKEN}`))
    expect(passedThrough(response)).toBe(true)
  })

  it("lets the public API through without a session", async () => {
    for (const path of [
      `/api/public/${TOKEN}`,
      `/api/public/${TOKEN}/files/u1/a.png`,
      `/api/public/${TOKEN}/attachments/att1`,
    ]) {
      const response = await proxy(request(path))
      expect(response.status, path).not.toBe(401)
      expect(passedThrough(response), path).toBe(true)
    }
  })

  it("neither redirects nor renews the cookie of a signed-in visitor", async () => {
    const cookie = await renewableCookie()
    for (const path of [`/p/${TOKEN}`, `/api/public/${TOKEN}`]) {
      const response = await proxy(request(path, cookie))
      expect(passedThrough(response), path).toBe(true)
      expect(response.headers.get("set-cookie"), path).toBeNull()
    }
    // The same cookie is renewed on an app page, so the check above means something.
    const app = await proxy(request("/documents", cookie))
    expect(app.headers.get("set-cookie")).toContain(AUTH_COOKIE_NAME)
  })

  it("still protects everything else", async () => {
    const page = await proxy(request("/documents/abc"))
    expect(page.status).toBe(307)
    expect(page.headers.get("location")).toContain("/login")

    for (const path of ["/api/documents", "/api/publications", "/api/publicx", "/api/files-public"]) {
      const response = await proxy(request(path))
      expect(response.status, path).toBe(401)
    }

    // Look-alikes of the public prefixes are not public.
    for (const path of ["/p", "/page", "/documents/p/x"]) {
      const response = await proxy(request(path))
      expect(response.status, path).toBe(307)
    }
  })

  it("does not let dot segments reach the app through the public prefix", async () => {
    // The URL parser resolves dot segments (also percent-encoded ones)
    // before the proxy sees the path.
    for (const path of ["/p/../documents/abc", "/p/%2e%2e/documents/abc", "/api/public/../documents"]) {
      const response = await proxy(request(path))
      expect(passedThrough(response), path).toBe(false)
    }
  })
})
