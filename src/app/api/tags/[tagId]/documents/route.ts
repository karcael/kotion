import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { listTaggedPages } from "@/lib/tags"

type RouteParams = { params: Promise<{ tagId: string }> }

// GET /api/tags/[tagId]/documents
// Pages that carry one of the caller's tags and that the caller can read
// now, trash excluded, most recently edited first. A page stays tagged after
// a share is removed but drops out of this list until access comes back.
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json(
        { error: "Oturum bulunamadı. Lütfen tekrar giriş yap." },
        { status: 401 }
      )
    }

    const { tagId } = await params
    const tag = await prisma.tag.findFirst({
      where: { id: tagId, userId: user.id },
      select: { id: true },
    })
    if (!tag) {
      return NextResponse.json({ error: "Etiket bulunamadı." }, { status: 404 })
    }

    return NextResponse.json(await listTaggedPages(user.id, tagId))
  } catch (error) {
    console.error("List tagged pages error:", error)
    return NextResponse.json({ error: "Sayfalar yüklenemedi." }, { status: 500 })
  }
}
