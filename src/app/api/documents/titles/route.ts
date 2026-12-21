import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { readJsonObject } from "@/lib/validation"

// One request answers for every page mention on a page.
const MAX_IDS = 100
// Page ids are cuids; anything else cannot be a page and is skipped.
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
// Access checks run a small recursive query each; a few at a time keeps a
// page full of mentions from taking every database connection at once.
const ACCESS_CHECKS_AT_ONCE = 8

interface PageTitle {
  id: string
  title: string
  icon: string | null
}

/** True when the user may read the page and neither it nor a page above it is in the trash. */
async function canRead(documentId: string, userId: string): Promise<boolean> {
  const access = await getAccessInfo(documentId, userId)
  return Boolean(access && !access.isArchived && access.archivedAncestors.length === 0)
}

// POST /api/documents/titles: current titles and icons of the given pages.
// Pages the user cannot read, deleted pages and pages in the trash are left
// out without saying why, so the answer reveals nothing about them.
export async function POST(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const body = await readJsonObject(request)
    const ids = body?.ids
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    }
    if (ids.length > MAX_IDS) {
      return NextResponse.json(
        { error: `Tek seferde en fazla ${MAX_IDS} sayfa sorulabilir.` },
        { status: 400 }
      )
    }

    const wanted = [...new Set(ids as string[])].filter((id) => ID_PATTERN.test(id))
    if (wanted.length === 0) return NextResponse.json([])

    const candidates = await prisma.document.findMany({
      where: { id: { in: wanted }, isArchived: false },
      select: { id: true, title: true, icon: true },
    })

    const readable: PageTitle[] = []
    for (let start = 0; start < candidates.length; start += ACCESS_CHECKS_AT_ONCE) {
      const batch = candidates.slice(start, start + ACCESS_CHECKS_AT_ONCE)
      const allowed = await Promise.all(batch.map((doc) => canRead(doc.id, user.id)))
      batch.forEach((doc, index) => {
        if (allowed[index]) readable.push({ id: doc.id, title: doc.title, icon: doc.icon })
      })
    }

    return NextResponse.json(readable)
  } catch (error) {
    console.error("Page titles error:", error)
    return NextResponse.json(
      { error: "Sayfa adları yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
