import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { readJsonObject } from "@/lib/validation"

// PATCH /api/documents/reorder — Sayfa sıralamasını güncelle
export async function PATCH(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const body = await readJsonObject(request)
    const orderedIds = body?.orderedIds

    if (
      !Array.isArray(orderedIds) ||
      orderedIds.length > 1000 ||
      orderedIds.some((id) => typeof id !== "string")
    ) {
      return NextResponse.json(
        { error: "Sayfa sırası kaydedilemedi." },
        { status: 400 }
      )
    }

    // Sıralama güncelle
    await Promise.all(
      orderedIds.map((id: string, index: number) =>
        prisma.document.updateMany({
          where: { id, userId: user.id },
          data: { position: index },
        })
      )
    )

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Reorder error:", error)
    return NextResponse.json(
      { error: "Sıralama güncellenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
