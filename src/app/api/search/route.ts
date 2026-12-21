import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { buildSnippet } from "@/lib/search-snippet"
import {
  SQL_FOLD_FROM,
  SQL_FOLD_TO,
  escapeLike,
  foldForSearch,
} from "@/lib/text-fold"
import { readablePagesCte } from "@/lib/tags"

const MAX_QUERY_LENGTH = 200
const MAX_RESULTS = 20
const MAX_TAG_ID_LENGTH = 64

interface SearchRow {
  id: string
  title: string
  icon: string | null
  parentId: string | null
  contentText: string | null
}

// GET /api/search?q=...&tag=...
// Searches titles and content of every page the user can reach: their own
// pages, pages shared with them, and everything below those pages. `tag`
// (one of the caller's own tags) limits the results to pages with that tag;
// with a tag the text may be empty, which lists the tag's pages. Another
// user's tag id simply finds nothing.
export async function GET(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const query = searchParams.get("q")?.trim().slice(0, MAX_QUERY_LENGTH) ?? ""
    // Tags: optional filter by one of the caller's own tags.
    const tagId = searchParams.get("tag")?.trim().slice(0, MAX_TAG_ID_LENGTH) || null
    if (!query && !tagId) return NextResponse.json([])

    // Both sides are folded the same way (case, Turkish letters), and the
    // user's wildcards are escaped so "%" and "_" only match themselves.
    const pattern = `%${escapeLike(foldForSearch(query))}%`
    const fold = (column: Prisma.Sql) =>
      Prisma.sql`lower(translate(${column}, ${SQL_FOLD_FROM}, ${SQL_FOLD_TO}))`

    const textFilter = query
      ? Prisma.sql`AND (
          ${fold(Prisma.sql`d.title`)} LIKE ${pattern} ESCAPE '\\'
          OR ${fold(Prisma.sql`coalesce(d."contentText", '')`)} LIKE ${pattern} ESCAPE '\\'
        )`
      : Prisma.empty
    // Tags: the tag must belong to the caller, so a foreign id matches nothing.
    const tagFilter = tagId
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM "DocumentTag" dt
          JOIN "Tag" t ON t.id = dt."tagId"
          WHERE dt."documentId" = d.id AND t.id = ${tagId} AND t."userId" = ${user.id}
        )`
      : Prisma.empty

    const rows = await prisma.$queryRaw<SearchRow[]>`
      WITH RECURSIVE ${readablePagesCte(user.id)}
      SELECT d.id, d.title, d.icon, d."parentId", d."contentText"
      FROM "Document" d
      JOIN reachable r ON r.id = d.id
      WHERE d."isArchived" = false
        ${textFilter}
        ${tagFilter}
      ORDER BY d."updatedAt" DESC
      LIMIT ${MAX_RESULTS}
    `

    const results = rows.map((doc) => {
      const contentSnippet =
        query && doc.contentText ? buildSnippet(doc.contentText, query) : null
      return {
        id: doc.id,
        title: doc.title,
        icon: doc.icon,
        parentId: doc.parentId,
        snippet: contentSnippet,
        // If there is no content snippet, the row matched on the title.
        matchedIn: contentSnippet ? ("content" as const) : ("title" as const),
      }
    })

    return NextResponse.json(results)
  } catch (error) {
    console.error("Search error:", error)
    return NextResponse.json(
      { error: "Arama sırasında bir hata oluştu." },
      { status: 500 }
    )
  }
}
