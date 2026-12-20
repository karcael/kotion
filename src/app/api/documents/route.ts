import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/auth"
import { getSharedDocuments, getAccessInfo } from "@/lib/document-access"
import { MAX_NESTING_DEPTH } from "@/lib/access-rules"
import { readJsonObject } from "@/lib/validation"
import { sweepTrash } from "@/lib/trash"
import { extractPlainText } from "@/lib/tiptap-text"
import { UNTITLED } from "@/lib/page-title"

// GET /api/documents - Dokümanları listele
export async function GET(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const parentId = searchParams.get("parentId")
    const favorites = searchParams.get("favorites") === "true"
    const archived = searchParams.get("archived") === "true"
    const shared = searchParams.get("shared") === "true"
    const all = searchParams.get("all") === "true"
    const recent = searchParams.get("recent") === "true"

    // Paylaşılan dokümanlar
    if (shared) {
      const sharedDocs = await getSharedDocuments(user.id)
      return NextResponse.json(sharedDocs)
    }

    // Tüm sayfalar (alt sayfalar dahil) — sayfa bağlantısı dialogu için
    if (all) {
      const documents = await prisma.document.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          title: true,
          icon: true,
          parentId: true,
        },
      })
      return NextResponse.json(documents)
    }

    // Recently updated documents
    if (recent) {
      const documents = await prisma.document.findMany({
        where: {
          isArchived: false,
          OR: [
            { userId: user.id },
            { collaborators: { some: { userId: user.id } } },
          ],
        },
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: { id: true, title: true, icon: true, updatedAt: true, parentId: true },
      })
      return NextResponse.json(documents)
    }

    if (archived) void sweepTrash()

    // Children of a page: everyone with access to the parent sees all of
    // them, whoever created them. Without access the list is simply empty.
    if (parentId) {
      const parentAccess = await getAccessInfo(parentId, user.id)
      if (!parentAccess) return NextResponse.json([])
    }

    const where = parentId
      ? { parentId, isArchived: false }
      : favorites
        ? // Favourites are listed flat, wherever they sit in the tree.
          { userId: user.id, isFavorite: true, isArchived: false }
        : archived
          ? { userId: user.id, isArchived: true }
          : { userId: user.id, isArchived: false, parentId: null }

    const documents = await prisma.document.findMany({
      where,
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        icon: true,
        coverImage: true,
        isArchived: true,
        archivedAt: true,
        isFavorite: true,
        isPublished: true,
        parentId: true,
        createdAt: true,
        updatedAt: true,
        position: true,
        // Yalnızca arşivlenmemiş çocukları say; aksi halde tüm çocukları çöpe
        // taşınmış bir sayfada boş genişletme oku görünür.
        _count: { select: { children: { where: { isArchived: false } } } },
      },
    })

    return NextResponse.json(documents)
  } catch (error) {
    console.error("List documents error:", error)
    return NextResponse.json(
      { error: "Sayfalar yüklenirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// POST /api/documents - Doküman oluştur
export async function POST(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json({ error: "Oturum bulunamadı. Lütfen tekrar giriş yap." }, { status: 401 })
    }

    const body = await readJsonObject(request)
    if (!body) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    }
    const { parentId, content, icon } = body
    const title = typeof body.title === "string" ? body.title.trim() : ""
    if (
      title.length > 500 ||
      (parentId != null && typeof parentId !== "string") ||
      (icon != null && typeof icon !== "string") ||
      (content != null && (typeof content !== "object" || Array.isArray(content)))
    ) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    }

    // Bir üst sayfaya bağlanıyorsa, kullanıcının o sayfada en az düzenleme
    // yetkisi olduğunu doğrula; aksi halde yabancı bir sayfanın altına ekleme
    // (cross-tenant) yapılabilir.
    if (parentId) {
      const parentAccess = await getAccessInfo(String(parentId), user.id)
      if (!parentAccess || parentAccess.role === "VIEWER") {
        return NextResponse.json(
          { error: "Üst sayfaya erişim yetkin yok." },
          { status: 403 }
        )
      }
      // A page created under a trashed page would show up neither in the
      // tree nor in the trash.
      if (parentAccess.isArchived || parentAccess.archivedAncestors.length > 0) {
        return NextResponse.json(
          { error: "Çöp kutusundaki bir sayfanın altına sayfa eklenemez." },
          { status: 409 }
        )
      }
      if (parentAccess.depth + 1 >= MAX_NESTING_DEPTH) {
        return NextResponse.json(
          {
            error: `Sayfalar en fazla ${MAX_NESTING_DEPTH} düzey iç içe olabilir.`,
          },
          { status: 400 }
        )
      }
    }

    // A new page goes to the end of its list. Without this every new page
    // would share position 0 and land second after any manual reordering.
    const last = await prisma.document.aggregate({
      where: parentId
        ? { parentId }
        : { userId: user.id, parentId: null },
      _max: { position: true },
    })

    const document = await prisma.document.create({
      data: {
        title: title || UNTITLED,
        parentId: parentId || null,
        userId: user.id,
        position: (last._max.position ?? -1) + 1,
        ...(content ? { content, contentText: extractPlainText(content) } : {}),
        ...(icon ? { icon } : {}),
      },
    })

    return NextResponse.json(document, { status: 201 })
  } catch (error) {
    console.error("Create document error:", error)
    return NextResponse.json(
      { error: "Sayfa oluşturulurken bir hata oluştu." },
      { status: 500 }
    )
  }
}
