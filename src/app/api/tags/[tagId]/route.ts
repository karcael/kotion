import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { isSameOriginRequest } from "@/lib/request-origin"
import { readJsonObject } from "@/lib/validation"
import {
  DUPLICATE_TAG_ERROR,
  isTagColor,
  parseTagName,
  tagNameKey,
} from "@/lib/tag-rules"
import { isUniqueViolation } from "@/lib/prisma-errors"
import { findUserTag } from "@/lib/tags"

const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."

type RouteParams = { params: Promise<{ tagId: string }> }

// Someone else's tag and a tag that does not exist get the same answer, so
// tag ids of other people are never confirmed.
const notFound = () =>
  NextResponse.json({ error: "Etiket bulunamadı." }, { status: 404 })

// PATCH /api/tags/[tagId]  { name?, color? }
// Renames or recolours one of the caller's tags.
export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    if (!isSameOriginRequest(request.headers)) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 403 })
    }

    const { tagId } = await params
    const body = await readJsonObject(request)
    if (!body || (!("name" in body) && !("color" in body))) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    }

    const data: { name?: string; nameKey?: string; color?: string } = {}
    if ("name" in body) {
      const parsed = parseTagName(body.name)
      if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
      data.name = parsed.name
      data.nameKey = tagNameKey(parsed.name)
    }
    if ("color" in body) {
      if (!isTagColor(body.color)) {
        return NextResponse.json({ error: "Geçersiz etiket rengi." }, { status: 400 })
      }
      data.color = body.color
    }

    try {
      const result = await prisma.tag.updateMany({
        where: { id: tagId, userId: user.id },
        data,
      })
      if (result.count === 0) return notFound()
    } catch (error) {
      if (isUniqueViolation(error)) {
        return NextResponse.json({ error: DUPLICATE_TAG_ERROR }, { status: 409 })
      }
      throw error
    }

    const tag = await findUserTag(user.id, tagId)
    return tag ? NextResponse.json(tag) : notFound()
  } catch (error) {
    console.error("Update tag error:", error)
    return NextResponse.json({ error: "Etiket güncellenemedi." }, { status: 500 })
  }
}

// DELETE /api/tags/[tagId]
// Deletes one of the caller's tags; it leaves every page it was on.
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    if (!isSameOriginRequest(request.headers)) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 403 })
    }

    const { tagId } = await params
    // The page links go with the tag (onDelete: Cascade).
    const result = await prisma.tag.deleteMany({
      where: { id: tagId, userId: user.id },
    })
    if (result.count === 0) return notFound()

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Delete tag error:", error)
    return NextResponse.json({ error: "Etiket silinemedi." }, { status: 500 })
  }
}
