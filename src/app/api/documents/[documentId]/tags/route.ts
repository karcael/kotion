import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { isSameOriginRequest } from "@/lib/request-origin"
import { readJsonObject } from "@/lib/validation"
import { parseTagIds } from "@/lib/tag-rules"
import { isForeignKeyViolation } from "@/lib/prisma-errors"
import { listPageTags } from "@/lib/tags"

const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."

type RouteParams = { params: Promise<{ documentId: string }> }

const pageNotFound = () =>
  NextResponse.json({ error: "Sayfa bulunamadı." }, { status: 404 })

const tagNotFound = () =>
  NextResponse.json({ error: "Etiket bulunamadı." }, { status: 404 })

/** True when every id is one of the user's tags. */
async function ownsAll(userId: string, tagIds: string[]): Promise<boolean> {
  const owned = await prisma.tag.count({ where: { id: { in: tagIds }, userId } })
  return owned === tagIds.length
}

// GET /api/documents/[documentId]/tags
// The caller's own tags on the page. Other people's tags on the same page are
// never part of the answer. Needs read access.
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    const { documentId } = await params
    const access = await getAccessInfo(documentId, user.id)
    if (!access) return pageNotFound()

    return NextResponse.json(await listPageTags(user.id, documentId))
  } catch (error) {
    console.error("List page tags error:", error)
    return NextResponse.json({ error: "Etiketler yüklenemedi." }, { status: 500 })
  }
}

// PUT /api/documents/[documentId]/tags  { tagIds }
// Replaces the caller's tags on the page with the given list (at most 20).
// Any reader may tag a page, viewers included, since the tags are only
// theirs; pages in the trash or under a trashed page cannot be tagged. Ids
// that are not the caller's tags are answered like unknown ids, also when a
// tag or the page is deleted while the request runs.
export async function PUT(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    if (!isSameOriginRequest(request.headers)) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 403 })
    }

    const { documentId } = await params
    const body = await readJsonObject(request)
    if (!body) return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    const parsed = parseTagIds(body.tagIds)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const tagIds = parsed.ids

    const access = await getAccessInfo(documentId, user.id)
    if (!access) return pageNotFound()
    if (access.isArchived || access.archivedAncestors.length > 0) {
      return NextResponse.json(
        { error: "Çöp kutusundaki bir sayfanın etiketleri değiştirilemez." },
        { status: 409 }
      )
    }

    if (!(await ownsAll(user.id, tagIds))) return tagNotFound()

    try {
      await prisma.$transaction(async (tx) => {
        // One writer per user and page at a time, so two requests at once
        // cannot leave the union of both lists (and more than the limit).
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(hashtext(${`tags:${user.id}:${documentId}`}))
        `
        await tx.documentTag.deleteMany({
          where: {
            documentId,
            tag: { userId: user.id },
            tagId: { notIn: tagIds },
          },
        })
        if (tagIds.length > 0) {
          await tx.documentTag.createMany({
            data: tagIds.map((tagId) => ({ documentId, tagId })),
            skipDuplicates: true,
          })
        }
      })
    } catch (error) {
      // A tag or the page was deleted after the checks above.
      if (!isForeignKeyViolation(error)) throw error
      return (await ownsAll(user.id, tagIds)) ? pageNotFound() : tagNotFound()
    }

    return NextResponse.json(await listPageTags(user.id, documentId))
  } catch (error) {
    console.error("Update page tags error:", error)
    return NextResponse.json({ error: "Etiketler kaydedilemedi." }, { status: 500 })
  }
}
