import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSessionContext } from "@/lib/auth"
import { clearedSessionCookieOptions } from "@/lib/session-token"
import { describeUserAgent } from "@/lib/session-rules"

/** Lists the browsers the user is signed in on, this one first. */
export async function GET() {
  try {
    const context = await getSessionContext()
    if (!context) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 })
    }

    const records = await prisma.session.findMany({
      where: { userId: context.user.id },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true },
    })
    const sessions = records
      .map((record) => ({
        id: record.id,
        label: describeUserAgent(record.userAgent),
        createdAt: record.createdAt,
        lastSeenAt: record.lastSeenAt,
        current: record.id === context.sessionId,
      }))
      .sort((a, b) => Number(b.current) - Number(a.current))

    return NextResponse.json({ sessions })
  } catch (error) {
    console.error("Session list error:", error)
    return NextResponse.json(
      { error: "Oturumlar yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

/** Signs the user out everywhere, this browser included. */
export async function DELETE() {
  try {
    const context = await getSessionContext()
    if (!context) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 })
    }

    await prisma.session.deleteMany({ where: { userId: context.user.id } })

    const response = NextResponse.json({ success: true })
    response.cookies.set(clearedSessionCookieOptions())
    return response
  } catch (error) {
    console.error("Sign out everywhere error:", error)
    return NextResponse.json(
      { error: "Oturumlar kapatılırken bir hata oluştu." },
      { status: 500 }
    )
  }
}
