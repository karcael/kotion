import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo, getDocumentWithAccess } from "@/lib/document-access"

type RouteParams = { params: Promise<{ documentId: string }> }

// GET /api/documents/[documentId]/collaborators
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { documentId } = await params
    const access = await getDocumentWithAccess(documentId, user.id)

    if (!access) {
      return NextResponse.json(
        { error: "Sayfa bulunamadı." },
        { status: 404 }
      )
    }

    // Names and e-mail addresses of the people a page is shared with are
    // only shown to the owner of the tree, who decides about sharing.
    if (!access.canManageSharing) {
      return NextResponse.json(
        { error: "Paylaşımı yalnızca çalışma alanının sahibi yönetebilir." },
        { status: 403 }
      )
    }

    const [collaborators, invitations] = await Promise.all([
      prisma.collaborator.findMany({
        where: { documentId },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.invitation.findMany({
        where: { documentId, status: "PENDING" },
        select: { id: true, email: true, role: true, status: true, createdAt: true },
      }),
    ])

    return NextResponse.json({
      owner: {
        id: access.document.userId,
      },
      collaborators: collaborators.map((c) => ({
        id: c.id,
        userId: c.user.id,
        name: c.user.name,
        email: c.user.email,
        role: c.role,
      })),
      pendingInvitations: invitations,
    })
  } catch (error) {
    console.error("List collaborators error:", error)
    return NextResponse.json(
      { error: "Paylaşılan kişiler yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// DELETE /api/documents/[documentId]/collaborators: remove a collaborator
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { documentId } = await params
    const { searchParams } = new URL(request.url)
    const targetUserId = searchParams.get("userId")

    if (!targetUserId) {
      return NextResponse.json(
        { error: "Kaldırılacak kullanıcının kimliği gerekli." },
        { status: 400 }
      )
    }

    // Only the owner of the tree may remove people.
    const access = await getAccessInfo(documentId, user.id)
    if (!access || !access.canManageSharing) {
      return NextResponse.json({ error: "Bu işlem için yetkin yok." }, { status: 403 })
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { email: true },
    })

    await prisma.$transaction(async (tx) => {
      await tx.collaborator.deleteMany({
        where: { documentId, userId: targetUserId },
      })
      if (targetUser) {
        await tx.invitation.deleteMany({
          where: { documentId, email: targetUser.email },
        })
      }
    })

    // Pages the removed person created inside this tree stay in the tree: if
    // they have no access left (no other share higher up), those pages pass
    // to the tree owner. Otherwise the removed person could keep writing in a
    // tree they were removed from, on pages the owner cannot even list.
    const remaining = await getAccessInfo(documentId, targetUserId)
    if (!remaining) {
      const subtree = await prisma.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE tree AS (
          SELECT id FROM "Document" WHERE "parentId" = ${documentId}
          UNION ALL
          SELECT d.id FROM "Document" d JOIN tree t ON d."parentId" = t.id
        )
        SELECT id FROM tree
      `
      if (subtree.length > 0) {
        await prisma.document.updateMany({
          where: {
            id: { in: subtree.map((r) => r.id) },
            userId: targetUserId,
          },
          data: { userId: access.rootOwnerId },
        })
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Remove collaborator error:", error)
    return NextResponse.json(
      { error: "Kişi kaldırılırken bir hata oluştu." },
      { status: 500 }
    )
  }
}
