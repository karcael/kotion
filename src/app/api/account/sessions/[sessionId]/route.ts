import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSessionContext } from "@/lib/auth"

/** Signs one other browser out. This browser signs out through /api/auth/logout. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const context = await getSessionContext()
    if (!context) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 })
    }

    const { sessionId } = await params
    if (sessionId === context.sessionId) {
      return NextResponse.json(
        { error: "Bu cihazdaki oturumu Çıkış Yap ile kapatabilirsin." },
        { status: 400 }
      )
    }

    // Scoped to the user: another person's session id deletes nothing.
    const result = await prisma.session.deleteMany({
      where: { id: sessionId, userId: context.user.id },
    })
    if (result.count === 0) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Session revoke error:", error)
    return NextResponse.json(
      { error: "Oturum kapatılırken bir hata oluştu." },
      { status: 500 }
    )
  }
}
