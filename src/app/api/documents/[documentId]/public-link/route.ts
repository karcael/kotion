import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getAccessInfo, type AccessInfo } from "@/lib/document-access"
import { prisma } from "@/lib/prisma"
import { logPublicError } from "@/lib/public-document"
import { generatePublicToken, publicPagePath, publicPageUrl } from "@/lib/public-link"
import { isSameOriginRequest } from "@/lib/request-origin"

type RouteParams = { params: Promise<{ documentId: string }> }

const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."
const NOT_FOUND_ERROR = "Sayfa bulunamadı."
const OWNER_ONLY_ERROR = "Herkese açık bağlantıyı yalnızca çalışma alanının sahibi yönetebilir."

/** What the share dialog shows. `url` is null while the link is off. */
interface PublicLinkState {
  enabled: boolean
  url: string | null
  /** The path of the page, for building the address on the client if needed. */
  path: string | null
  since: string | null
}

const json = (body: unknown, status = 200) =>
  // The answer holds the token: never stored by a cache.
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })

function stateOf(
  request: Request,
  row: { publicToken: string | null; publicSince: Date | null }
): PublicLinkState {
  if (!row.publicToken) return { enabled: false, url: null, path: null, since: null }
  return {
    enabled: true,
    url: publicPageUrl(request.headers, row.publicToken),
    path: publicPagePath(row.publicToken),
    since: row.publicSince?.toISOString() ?? null,
  }
}

type Gate =
  | { ok: true; documentId: string; access: AccessInfo }
  | { ok: false; response: NextResponse }

/**
 * Who may see and switch the public link: the owner of the tree, the same
 * person who decides who the page is shared with (see the collaborators
 * route). No access answers 404 as for an unknown page; a collaborator who
 * can see the page but not manage sharing gets 403, as in the collaborators
 * route.
 */
async function gate(request: Request, params: RouteParams["params"], write: boolean): Promise<Gate> {
  const user = await getSession()
  if (!user) return { ok: false, response: json({ error: SESSION_ERROR }, 401) }

  // Switching is a state change a page on another site must not trigger.
  if (write && !isSameOriginRequest(request.headers)) {
    return { ok: false, response: json({ error: "Geçersiz istek." }, 403) }
  }

  const { documentId } = await params
  const access = await getAccessInfo(documentId, user.id)
  if (!access) return { ok: false, response: json({ error: NOT_FOUND_ERROR }, 404) }
  if (!access.canManageSharing) {
    return { ok: false, response: json({ error: OWNER_ONLY_ERROR }, 403) }
  }
  return { ok: true, documentId, access }
}

async function readState(request: Request, documentId: string): Promise<PublicLinkState | null> {
  const row = await prisma.document.findUnique({
    where: { id: documentId },
    select: { publicToken: true, publicSince: true },
  })
  return row ? stateOf(request, row) : null
}

// GET /api/documents/[documentId]/public-link
// Whether the page has a public link, its address and since when.
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const result = await gate(request, params, false)
    if (!result.ok) return result.response
    const state = await readState(request, result.documentId)
    return state ? json(state) : json({ error: NOT_FOUND_ERROR }, 404)
  } catch (error) {
    logPublicError("Public link status error", error)
    return json({ error: "Bağlantı bilgisi yüklenemedi." }, 500)
  }
}

// POST /api/documents/[documentId]/public-link
// Switches the public link on with a new random token. A link that is
// already on stays as it is (a second click must not replace it).
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const result = await gate(request, params, true)
    if (!result.ok) return result.response
    const { documentId, access } = result

    if (access.isArchived || access.archivedAncestors.length > 0) {
      return json({ error: "Çöp kutusundaki bir sayfa herkese açılamaz." }, 409)
    }

    // Written with SQL so that updatedAt stays as it is: switching the link
    // is not an edit of the page (recovery compares updatedAt). The
    // condition keeps an existing token when two requests race.
    await prisma.$executeRaw`
      UPDATE "Document"
      SET "publicToken" = ${generatePublicToken(randomBytes)}, "publicSince" = ${new Date()}
      WHERE id = ${documentId} AND "publicToken" IS NULL
    `
    const state = await readState(request, documentId)
    return state ? json(state) : json({ error: NOT_FOUND_ERROR }, 404)
  } catch (error) {
    logPublicError("Public link enable error", error)
    return json({ error: "Herkese açık bağlantı oluşturulamadı." }, 500)
  }
}

// DELETE /api/documents/[documentId]/public-link
// Switches the public link off. The token is deleted, so the address never
// works again; switching on later creates a different one.
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const result = await gate(request, params, true)
    if (!result.ok) return result.response

    await prisma.$executeRaw`
      UPDATE "Document"
      SET "publicToken" = NULL, "publicSince" = NULL
      WHERE id = ${result.documentId}
    `
    return json({ enabled: false, url: null, path: null, since: null } satisfies PublicLinkState)
  } catch (error) {
    logPublicError("Public link disable error", error)
    return json({ error: "Herkese açık bağlantı kapatılamadı." }, 500)
  }
}
