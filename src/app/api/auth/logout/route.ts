import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import {
  AUTH_COOKIE_NAME,
  clearedSessionCookieOptions,
  verifySessionToken,
} from "@/lib/session-token"

export async function POST() {
  // End the session on the server, so a copy of the cookie is useless after
  // the sign out. If that fails the cookie is kept and the caller is told,
  // so the user can try again instead of believing they are signed out.
  try {
    const token = (await cookies()).get(AUTH_COOKIE_NAME)?.value
    const payload = token ? await verifySessionToken(token) : null
    if (payload?.sessionId) {
      await prisma.session.deleteMany({
        where: { id: payload.sessionId, userId: payload.userId },
      })
    }
  } catch (error) {
    console.error("Failed to end the session record:", error)
    return NextResponse.json(
      { error: "Çıkış yapılırken bir hata oluştu." },
      { status: 500 }
    )
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(clearedSessionCookieOptions())
  return response
}
