import { isSafeId } from "@/lib/attachment-rules"
import { prisma } from "@/lib/prisma"
import { logPublicError, lookupPublicDocument } from "@/lib/public-document"
import {
  attachmentFileResponse,
  publicNotFound,
  publicServerError,
  publicTooManyRequests,
} from "@/lib/public-response"

type RouteParams = { params: Promise<{ token: string; attachmentId: string }> }

// GET /api/public/[token]/attachments/[attachmentId]
// Downloads an attachment without a session, only when it belongs to the
// public page and a block in the page's current content shows it.
export async function GET(request: Request, { params }: RouteParams) {
  return serve(request, params, true)
}

// HEAD /api/public/[token]/attachments/[attachmentId]
// The block asks with HEAD before it downloads; same checks, no body.
export async function HEAD(request: Request, { params }: RouteParams) {
  return serve(request, params, false)
}

async function serve(
  request: Request,
  params: RouteParams["params"],
  withBody: boolean
): Promise<Response> {
  try {
    const { token, attachmentId } = await params
    const lookup = await lookupPublicDocument(token, request.headers)
    if (lookup.status === "rate-limited") return publicTooManyRequests(lookup.retryAfterSeconds)
    if (lookup.status === "not-found") return publicNotFound()

    if (!isSafeId(attachmentId) || !lookup.build.attachments.has(attachmentId)) {
      return publicNotFound()
    }

    const attachment = await prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: { id: true, documentId: true, name: true, mimeType: true, storedName: true },
    })
    // Checked again here: the page's blocks are not trusted to name only
    // its own attachments.
    if (!attachment || attachment.documentId !== lookup.documentId) return publicNotFound()

    return (await attachmentFileResponse(attachment, withBody)) ?? publicNotFound()
  } catch (error) {
    logPublicError("Public attachment error", error)
    return publicServerError()
  }
}
