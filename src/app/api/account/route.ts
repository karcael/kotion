import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { cleanName, readJsonObject } from "@/lib/validation"

/** Updates the signed-in user's own profile. */
export async function PATCH(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 })
    }

    const body = await readJsonObject(request)
    const name = cleanName(body?.name)
    if (!name) {
      return NextResponse.json({ error: "Geçerli bir ad yaz." }, { status: 400 })
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { name },
      select: { id: true, name: true, email: true },
    })
    return NextResponse.json({ user: updated })
  } catch (error) {
    console.error("Account update error:", error)
    return NextResponse.json(
      { error: "Profil güncellenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
