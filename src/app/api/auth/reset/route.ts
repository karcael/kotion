import { NextResponse } from "next/server"
import { clearedSessionCookieOptions } from "@/lib/session-token"

// GET /api/auth/reset
// Drops a session cookie that is signed correctly but no longer maps to a
// user, then sends the browser to the login page. Server components cannot
// clear cookies themselves, and without this the middleware (valid signature,
// so "/login" redirects to the app) and the app layout (no such user, so it
// redirects to "/login") would bounce the browser forever.
export async function GET() {
  // Relative Location on purpose: behind the standalone server the request
  // URL carries the internal bind address (0.0.0.0:3000), so an absolute
  // redirect built from it would send the browser to an unreachable host.
  const response = new NextResponse(null, {
    status: 307,
    headers: { Location: "/login" },
  })
  response.cookies.set(clearedSessionCookieOptions())
  return response
}
