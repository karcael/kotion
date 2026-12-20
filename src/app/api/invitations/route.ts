import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { isValidEmail } from "@/lib/validation"

// POST /api/invitations — Davet gönder
export async function POST(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const { documentId, email, role = "EDITOR" } = body ?? {}

    if (typeof documentId !== "string" || typeof email !== "string") {
      return NextResponse.json(
        { error: "Sayfa ve e-posta adresi gerekli." },
        { status: 400 }
      )
    }

    if (role !== "EDITOR" && role !== "VIEWER") {
      return NextResponse.json(
        { error: "Geçersiz rol." },
        { status: 400 }
      )
    }

    const normalizedEmail = email.trim().toLowerCase()

    if (!isValidEmail(normalizedEmail)) {
      return NextResponse.json(
        { error: "Geçerli bir e-posta adresi gir." },
        { status: 400 }
      )
    }

    if (normalizedEmail === user.email) {
      return NextResponse.json(
        { error: "Kendini davet edemezsin." },
        { status: 400 }
      )
    }

    // Only the owner of the tree decides who it is shared with. A page that a
    // collaborator created inside someone else's tree cannot be used to let
    // third parties in.
    const access = await getAccessInfo(documentId, user.id)
    if (!access || !access.canManageSharing) {
      return NextResponse.json(
        { error: "Sayfa bulunamadı ya da paylaşma yetkin yok." },
        { status: 404 }
      )
    }

    // Davet edilen kullanıcı sistemde var mı?
    const invitee = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    })

    // Zaten davet edilmiş mi?
    const existing = await prisma.invitation.findUnique({
      where: { documentId_email: { documentId, email: normalizedEmail } },
    })

    if (existing) {
      if (existing.status === "ACCEPTED") {
        return NextResponse.json(
          { error: "Bu kişinin sayfaya zaten erişimi var." },
          { status: 409 }
        )
      }
      // Bekleyen daveti güncelle
      const updated = await prisma.invitation.update({
        where: { id: existing.id },
        data: { status: "PENDING", role },
      })
      return NextResponse.json(updated)
    }

    const invitation = await prisma.invitation.create({
      data: {
        email: normalizedEmail,
        role,
        documentId,
        inviterId: user.id,
        inviteeId: invitee?.id || null,
      },
    })

    return NextResponse.json(invitation, { status: 201 })
  } catch (error) {
    console.error("Create invitation error:", error)
    return NextResponse.json(
      { error: "Davet gönderilirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// GET /api/invitations — Kullanıcının bekleyen davetlerini listele
export async function GET() {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const invitations = await prisma.invitation.findMany({
      where: {
        OR: [{ inviteeId: user.id }, { email: user.email }],
        status: "PENDING",
      },
      include: {
        document: { select: { id: true, title: true, icon: true } },
        inviter: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(invitations)
  } catch (error) {
    console.error("List invitations error:", error)
    return NextResponse.json(
      { error: "Davetler yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
