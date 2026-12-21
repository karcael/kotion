import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"

type RouteParams = { params: Promise<{ documentId: string }> }

// Same bound as the access walk in document-access.ts: it only stops a
// corrupted parent loop from spinning.
const CHAIN_WALK_LIMIT = 200

interface PersonRow {
  id: string
  name: string
}

// GET /api/documents/[documentId]/people: who can be mentioned on a page.
// These are the people who can read it: the owners of the page and of the
// pages above it (the tree owner among them) and everyone with an accepted
// share on any of those pages. Only id and name are returned, never an
// e-mail address, so any reader of the page may ask.
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { documentId } = await params
    const access = await getAccessInfo(documentId, user.id)
    if (!access) {
      return NextResponse.json({ error: "Sayfa bulunamadı." }, { status: 404 })
    }

    const people = await prisma.$queryRaw<PersonRow[]>`
      WITH RECURSIVE chain AS (
        SELECT d.id, d."parentId", d."userId", 0 AS depth
        FROM "Document" d
        WHERE d.id = ${documentId}
        UNION ALL
        SELECT p.id, p."parentId", p."userId", c.depth + 1
        FROM "Document" p
        JOIN chain c ON p.id = c."parentId"
        WHERE c.depth < ${CHAIN_WALK_LIMIT}
      )
      SELECT u.id, u.name
      FROM "User" u
      WHERE u.id IN (SELECT chain."userId" FROM chain)
         OR u.id IN (
           SELECT col."userId"
           FROM "Collaborator" col
           JOIN chain ON col."documentId" = chain.id
         )
    `

    people.sort((a, b) => a.name.localeCompare(b.name, "tr"))
    return NextResponse.json(people.map(({ id, name }) => ({ id, name })))
  } catch (error) {
    console.error("List people error:", error)
    return NextResponse.json(
      { error: "Kişiler yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
