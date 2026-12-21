import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getDocumentWithAccess } from "@/lib/document-access"
import {
  archiveVerdict,
  deletionVerdict,
  restoreVerdict,
} from "@/lib/access-rules"
import { readJsonObject } from "@/lib/validation"
import { extractPlainText } from "@/lib/tiptap-text"
import { isPageEdit } from "@/lib/edit-tracking"

const TITLE_MAX_LENGTH = 500

// Returns a message when a field of a page update has the wrong shape.
function invalidUpdate(body: Record<string, unknown>): string | null {
  if ("title" in body) {
    if (typeof body.title !== "string" || body.title.length > TITLE_MAX_LENGTH) {
      return `Başlık en fazla ${TITLE_MAX_LENGTH} karakter olabilir.`
    }
  }
  for (const field of ["isArchived", "isFavorite", "isPublished", "showOutline"]) {
    if (field in body && typeof body[field] !== "boolean") {
      return "Geçersiz istek."
    }
  }
  for (const field of ["icon", "coverImage"]) {
    const value = body[field]
    if (field in body && value !== null && typeof value !== "string") {
      return "Geçersiz istek."
    }
  }
  // A cover is an uploaded file or a web address, never a script URL.
  const cover = body.coverImage
  if (typeof cover === "string" && !/^(\/|https?:\/\/)/i.test(cover)) {
    return "Geçersiz kapak adresi."
  }
  if ("baseVersion" in body && !Number.isInteger(body.baseVersion)) {
    return "Geçersiz istek."
  }
  const content = body.content
  if (
    "content" in body &&
    content !== null &&
    (typeof content !== "object" || Array.isArray(content))
  ) {
    return "Geçersiz sayfa içeriği."
  }
  return null
}

type RouteParams = { params: Promise<{ documentId: string }> }

// GET /api/documents/[documentId]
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

    // contentText is a search mirror of content; the client never needs it.
    const { contentText: _contentText, ...document } = access.document
    return NextResponse.json({
      ...document,
      role: access.role,
      canManageSharing: access.canManageSharing,
      ancestors: access.ancestors,
    })
  } catch (error) {
    console.error("Get document error:", error)
    return NextResponse.json(
      { error: "Sayfa yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// PATCH /api/documents/[documentId]
export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { documentId } = await params
    const body = await readJsonObject(request)
    if (!body) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    }
    const invalid = invalidUpdate(body)
    if (invalid) {
      return NextResponse.json({ error: invalid }, { status: 400 })
    }
    const access = await getDocumentWithAccess(documentId, user.id)

    if (!access) {
      return NextResponse.json(
        { error: "Sayfa bulunamadı." },
        { status: 404 }
      )
    }

    // Viewers cannot edit.
    if (access.role === "VIEWER") {
      return NextResponse.json(
        { error: "Bu sayfayı düzenleme yetkin yok." },
        { status: 403 }
      )
    }

    // Only the owner may trash, favourite or publish a page.
    const ownerOnlyFields = ["isArchived", "isFavorite", "isPublished"]
    if (access.role !== "OWNER") {
      for (const field of ownerOnlyFields) {
        if (field in body) {
          return NextResponse.json(
            { error: "Bu işlemi yalnızca sayfa sahibi yapabilir." },
            { status: 403 }
          )
        }
      }
    }

    const allowedFields = [
      "title",
      "content",
      "icon",
      "coverImage",
      "isArchived",
      "isFavorite",
      "isPublished",
      "showOutline",
    ]
    const updateData: Record<string, unknown> = {}

    for (const field of allowedFields) {
      if (field in body) {
        updateData[field] = body[field]
      }
    }
    // Only a changed title or content moves the page up in "recent pages".
    const editedAt = isPageEdit(access.document, body) ? new Date() : null
    if (editedAt) updateData.lastEditedAt = editedAt
    if ("content" in body) {
      updateData.contentText = extractPlainText(body.content)
      updateData.contentVersion = { increment: 1 }

      // Optimistic concurrency: a client that says which version its edit is
      // based on only writes if that is still the current one. The check and
      // the write are one statement, so two writers cannot both pass.
      if (typeof body.baseVersion === "number") {
        const written = await prisma.document.updateMany({
          where: { id: documentId, contentVersion: body.baseVersion },
          data: {
            content: body.content as Prisma.InputJsonValue,
            contentText: updateData.contentText as string,
            contentVersion: { increment: 1 },
            ...(editedAt ? { lastEditedAt: editedAt } : {}),
          },
        })
        if (written.count === 0) {
          return NextResponse.json(
            { error: "Sayfa başka bir yerde değişti.", code: "VERSION_CONFLICT" },
            { status: 409 }
          )
        }
        delete updateData.content
        delete updateData.contentText
        delete updateData.contentVersion
        delete updateData.lastEditedAt
      }
    }

    let document
    if (body.isArchived === true) {
      // Move the page and everything below it to the trash in one
      // transaction. Pages trashed together share one timestamp; pages below
      // that were already in the trash keep their own.
      const descendants = await collectDescendants(documentId)
      const verdict = archiveVerdict({
        requesterId: user.id,
        rootOwnerId: access.rootOwnerId,
        subtreeOwnerIds: [
          access.document.userId,
          ...descendants.map((d) => d.userId),
        ],
      })
      if (verdict !== "ok") {
        return NextResponse.json(
          {
            error:
              "Bu sayfanın altında başka kişilere ait sayfalar var. Sayfayı yalnızca çalışma alanının sahibi çöp kutusuna taşıyabilir.",
          },
          { status: 409 }
        )
      }
      const archivedAt = new Date()
      updateData.archivedAt = archivedAt
      const descendantIds = descendants.map((d) => d.id)
      document = await prisma.$transaction(async (tx) => {
        if (descendantIds.length > 0) {
          await tx.document.updateMany({
            where: { id: { in: descendantIds }, isArchived: false },
            data: { isArchived: true, archivedAt },
          })
        }
        return tx.document.update({ where: { id: documentId }, data: updateData })
      })
    } else if (body.isArchived === false) {
      // Restoring brings back the pages that went to the trash together with
      // this one, and the archived pages above it if they are the requester's
      // to restore.
      if (access.archivedAncestors.length > 0) {
        const verdict = restoreVerdict({
          requesterId: user.id,
          rootOwnerId: access.rootOwnerId,
          archivedAncestorOwnerIds: access.archivedAncestors.map(
            (a) => a.ownerId
          ),
        })
        if (verdict !== "ok") {
          return NextResponse.json(
            {
              error:
                "Önce üst sayfanın çöp kutusundan geri yüklenmesi gerekiyor.",
            },
            { status: 409 }
          )
        }
      }
      updateData.archivedAt = null
      const ancestorIds = access.archivedAncestors.map((a) => a.id)
      const trashedWith = access.document.archivedAt
      const descendantIds = trashedWith
        ? (await collectDescendants(documentId)).map((d) => d.id)
        : []
      document = await prisma.$transaction(async (tx) => {
        if (ancestorIds.length > 0) {
          await tx.document.updateMany({
            where: { id: { in: ancestorIds } },
            data: { isArchived: false, archivedAt: null },
          })
        }
        if (descendantIds.length > 0 && trashedWith) {
          await tx.document.updateMany({
            where: {
              id: { in: descendantIds },
              isArchived: true,
              archivedAt: trashedWith,
            },
            data: { isArchived: false, archivedAt: null },
          })
        }
        return tx.document.update({ where: { id: documentId }, data: updateData })
      })
    } else if (Object.keys(updateData).length > 0) {
      document = await prisma.document.update({
        where: { id: documentId },
        data: updateData,
      })
    } else {
      // Nothing left to write (the content went through the versioned write).
      document = await prisma.document.findUniqueOrThrow({
        where: { id: documentId },
      })
    }

    // The client already has the content it just sent; echoing a large page
    // back on every save would only cost bandwidth.
    const { content: _content, contentText: _contentText, ...saved } = document
    return NextResponse.json(saved)
  } catch (error) {
    console.error("Update document error:", error)
    return NextResponse.json(
      { error: "Sayfa güncellenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// DELETE /api/documents/[documentId]: owner only
export async function DELETE(request: Request, { params }: RouteParams) {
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

    if (access.role !== "OWNER") {
      return NextResponse.json(
        { error: "Sayfayı yalnızca sahibi silebilir." },
        { status: 403 }
      )
    }

    const descendants = await collectDescendants(documentId)
    const verdict = deletionVerdict({
      requesterId: user.id,
      rootOwnerId: access.rootOwnerId,
      isArchived: access.document.isArchived,
      subtreeOwnerIds: [
        access.document.userId,
        ...descendants.map((d) => d.userId),
      ],
    })
    if (verdict === "not-archived") {
      return NextResponse.json(
        {
          error:
            "Sayfa kalıcı olarak silinmeden önce çöp kutusuna taşınmalı.",
        },
        { status: 409 }
      )
    }
    if (verdict === "foreign-pages") {
      return NextResponse.json(
        {
          error:
            "Bu sayfanın altında başka kişilere ait sayfalar var. Sayfayı yalnızca çalışma alanının sahibi kalıcı olarak silebilir.",
        },
        { status: 409 }
      )
    }

    // Delete the page and its whole subtree in one statement.
    await prisma.document.deleteMany({
      where: { id: { in: [documentId, ...descendants.map((d) => d.id)] } },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Delete document error:", error)
    return NextResponse.json(
      { error: "Sayfa silinirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// Collects every page below a node, level by level (one query per depth
// level instead of one per page). Bounded to avoid runaway loops on cycles.
async function collectDescendants(
  rootId: string
): Promise<{ id: string; userId: string }[]> {
  const found: { id: string; userId: string }[] = []
  let frontier = [rootId]
  let depth = 0
  while (frontier.length > 0 && depth < 200) {
    const children = await prisma.document.findMany({
      where: { parentId: { in: frontier } },
      select: { id: true, userId: true },
    })
    if (children.length === 0) break
    found.push(...children)
    frontier = children.map((c) => c.id)
    depth++
  }
  return found
}
