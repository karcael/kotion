import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"

type RouteParams = { params: Promise<{ invitationId: string }> }

// PATCH /api/invitations/[invitationId] — Onayla veya reddet
export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { invitationId } = await params
    const { status } = await request.json()

    if (!["ACCEPTED", "DECLINED"].includes(status)) {
      return NextResponse.json(
        { error: "Geçersiz davet yanıtı." },
        { status: 400 }
      )
    }

    const invitation = await prisma.invitation.findFirst({
      where: {
        id: invitationId,
        OR: [{ inviteeId: user.id }, { email: user.email }],
        status: "PENDING",
      },
    })

    if (!invitation) {
      return NextResponse.json(
        { error: "Davet bulunamadı." },
        { status: 404 }
      )
    }

    if (status === "ACCEPTED") {
      const target = await prisma.document.findUnique({
        where: { id: invitation.documentId },
        select: { isArchived: true },
      })
      if (!target || target.isArchived) {
        return NextResponse.json(
          { error: "Bu sayfa çöp kutusunda olduğu için davet kabul edilemiyor." },
          { status: 409 }
        )
      }
      // İşbirlikçi kaydı oluştur
      await prisma.collaborator.upsert({
        where: {
          documentId_userId: {
            documentId: invitation.documentId,
            userId: user.id,
          },
        },
        create: {
          documentId: invitation.documentId,
          userId: user.id,
          role: invitation.role,
        },
        update: {
          role: invitation.role,
        },
      })
    }

    // Davet durumunu güncelle
    const updated = await prisma.invitation.update({
      where: { id: invitationId },
      data: {
        status: status as "ACCEPTED" | "DECLINED",
        inviteeId: user.id,
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error("Update invitation error:", error)
    return NextResponse.json(
      { error: "Davet güncellenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// DELETE /api/invitations/[invitationId] — Daveti iptal et (gönderen tarafından)
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { invitationId } = await params

    const pending = await prisma.invitation.findFirst({
      where: { id: invitationId, status: "PENDING" },
    })
    // The sender may cancel an invitation, and so may the owner of the tree
    // the page lives in.
    const invitation =
      pending &&
      (pending.inviterId === user.id ||
        (await getAccessInfo(pending.documentId, user.id))?.canManageSharing)
        ? pending
        : null

    if (!invitation) {
      return NextResponse.json(
        { error: "Davet bulunamadı veya iptal edilemez." },
        { status: 404 }
      )
    }

    await prisma.invitation.delete({
      where: { id: invitationId },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Delete invitation error:", error)
    return NextResponse.json(
      { error: "Davet iptal edilirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
