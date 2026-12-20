import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { clearedSessionCookieOptions } from "@/lib/session-token"

export async function GET() {
  try {
    const user = await getSession()

    if (!user) {
      const response = NextResponse.json(
        { error: "Oturum bulunamadı." },
        { status: 401 }
      )
      // Drop a cookie that no longer maps to a session (expired, signed out
      // elsewhere, or its user was removed) so the next page load goes
      // straight to the login page.
      response.cookies.set(clearedSessionCookieOptions())
      return response
    }

    return NextResponse.json({ user })
  } catch (error) {
    console.error("Session error:", error)
    return NextResponse.json(
      { error: "Oturum kontrolü sırasında bir hata oluştu." },
      { status: 500 }
    )
  }
}
