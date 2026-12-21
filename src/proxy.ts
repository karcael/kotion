import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import {
  AUTH_COOKIE_NAME,
  sessionCookieOptions,
  signSessionToken,
  verifySessionToken,
} from "@/lib/session-token"
import {
  BACKGROUND_REQUEST_HEADER,
  DEFAULT_AFTER_LOGIN_PATH,
  safeNextPath,
  shouldRenewSession,
} from "@/lib/session-policy"
import { isPublicPath } from "@/lib/public-link"

function redirectToLogin(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const url = new URL("/login", request.url)
  const next = safeNextPath(`${pathname}${search}`)
  // Carry the page the user was on, so signing in returns them to it.
  if (next !== DEFAULT_AFTER_LOGIN_PATH) url.searchParams.set("next", next)
  return NextResponse.redirect(url)
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Public links (/p/<token> and /api/public/...) are read without a session.
  // They pass untouched: no session check, no renewal of a signed-in
  // visitor's cookie and no redirect into the app. Their routes decide
  // everything themselves.
  if (isPublicPath(pathname)) {
    return NextResponse.next()
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value
  const session = token ? await verifySessionToken(token) : null
  const isApiRoute = pathname.startsWith("/api")

  // Entry point: send the visitor to the app or to the login page.
  if (pathname === "/") {
    return NextResponse.redirect(
      new URL(session ? DEFAULT_AFTER_LOGIN_PATH : "/login", request.url)
    )
  }

  // Auth pages: a signed-in user has nothing to do here.
  if (pathname.startsWith("/login") || pathname.startsWith("/register")) {
    if (session) {
      const next = safeNextPath(request.nextUrl.searchParams.get("next"))
      return NextResponse.redirect(new URL(next, request.url))
    }
    return NextResponse.next()
  }

  // Auth API routes are public.
  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next()
  }

  // Protected routes. API routes answer 401 instead of redirecting: a fetch
  // would follow the redirect, receive HTML and never notice the session ended.
  if (!session) {
    if (isApiRoute) {
      return NextResponse.json(
        {
          error: token
            ? "Oturum süresi doldu."
            : "Oturum bulunamadı. Lütfen tekrar giriş yap.",
        },
        { status: 401 }
      )
    }
    return redirectToLogin(request)
  }

  const response = NextResponse.next()

  // Sliding expiry: while the user keeps using the app the session is renewed,
  // up to an absolute limit counted from the last password entry. Background
  // polls are excluded so an idle open tab does not extend it.
  const isBackground = request.headers.has(BACKGROUND_REQUEST_HEADER)
  if (
    !isBackground &&
    shouldRenewSession(
      session.iat,
      Math.floor(Date.now() / 1000),
      session.startedAt
    )
  ) {
    const renewed = await signSessionToken(
      session.userId,
      session.email,
      session.startedAt,
      session.sessionId
    )
    response.cookies.set(sessionCookieOptions(renewed))
  }

  return response
}

export const config = {
  // Static assets in /public must stay reachable without a session, otherwise
  // the login page cannot load its own favicon and logo.
  // The attachment upload is left out as well: the proxy buffers request
  // bodies only up to 10 MB and silently cuts larger ones. That route checks
  // the session itself.
  matcher: [
    "/((?!_next/static|_next/image|api/files|api/documents/[^/]+/attachments(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|webmanifest)$).*)",
  ],
}
