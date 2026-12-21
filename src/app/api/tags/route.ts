import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { isSameOriginRequest } from "@/lib/request-origin"
import { readJsonObject } from "@/lib/validation"
import {
  DUPLICATE_TAG_ERROR,
  MAX_TAGS_PER_USER,
  isTagColor,
  nextTagColor,
  parseTagName,
  tagNameKey,
} from "@/lib/tag-rules"
import { isUniqueViolation } from "@/lib/prisma-errors"
import { listUserTags } from "@/lib/tags"

const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."

// GET /api/tags
// The caller's own tags with the number of pages they can still read that
// carry each one (trash excluded), in Turkish alphabetical order.
export async function GET() {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    return NextResponse.json(await listUserTags(user.id))
  } catch (error) {
    console.error("List tags error:", error)
    return NextResponse.json({ error: "Etiketler yüklenemedi." }, { status: 500 })
  }
}

// POST /api/tags  { name, color? }
// Creates a tag for the caller. Without a colour the next one in the palette
// rotation is used. The per-user limit holds under concurrent requests.
export async function POST(request: Request) {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    if (!isSameOriginRequest(request.headers)) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 403 })
    }

    const body = await readJsonObject(request)
    if (!body) return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })

    const parsed = parseTagName(body.name)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    if ("color" in body && body.color !== undefined && !isTagColor(body.color)) {
      return NextResponse.json({ error: "Geçersiz etiket rengi." }, { status: 400 })
    }

    const requestedColor = isTagColor(body.color) ? body.color : null
    try {
      const created = await prisma.$transaction(async (tx) => {
        // One creator per user at a time: the count below then sees every
        // tag made before, so two requests at once cannot pass the limit.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tags:${user.id}`}))`
        const count = await tx.tag.count({ where: { userId: user.id } })
        if (count >= MAX_TAGS_PER_USER) return null
        return tx.tag.create({
          data: {
            userId: user.id,
            name: parsed.name,
            nameKey: tagNameKey(parsed.name),
            color: requestedColor ?? nextTagColor(count),
          },
          select: { id: true, name: true, color: true },
        })
      })
      if (!created) {
        return NextResponse.json(
          { error: `En fazla ${MAX_TAGS_PER_USER} etiketin olabilir.` },
          { status: 409 }
        )
      }
      return NextResponse.json({ ...created, pageCount: 0 }, { status: 201 })
    } catch (error) {
      if (isUniqueViolation(error)) {
        return NextResponse.json({ error: DUPLICATE_TAG_ERROR }, { status: 409 })
      }
      throw error
    }
  } catch (error) {
    console.error("Create tag error:", error)
    return NextResponse.json({ error: "Etiket oluşturulamadı." }, { status: 500 })
  }
}
