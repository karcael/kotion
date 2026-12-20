import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"

type RouteParams = { params: Promise<{ documentId: string }> }

// GET /api/documents/[documentId]/version
// What the editor polls: a few bytes that say whether the page changed. The
// full page is only fetched when contentVersion differs from the one the
// client already has.
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { documentId } = await params
    const access = await getAccessInfo(documentId, user.id)
    if (!access) {
      return NextResponse.json({ error: "Sayfa bulunamadı." }, { status: 404 })
    }

    const state = await prisma.document.findUnique({
      where: { id: documentId },
      select: { contentVersion: true, updatedAt: true, isArchived: true },
    })
    if (!state) {
      return NextResponse.json({ error: "Sayfa bulunamadı." }, { status: 404 })
    }

    return NextResponse.json({ ...state, role: access.role })
  } catch (error) {
    console.error("Get document version error:", error)
    return NextResponse.json(
      { error: "Sayfa durumu alınırken bir hata oluştu." },
      { status: 500 }
    )
  }
}
