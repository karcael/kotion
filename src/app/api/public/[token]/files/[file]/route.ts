import { logPublicError, lookupPublicDocument } from "@/lib/public-document"
import {
  publicNotFound,
  publicServerError,
  publicTooManyRequests,
  uploadedFileResponse,
} from "@/lib/public-response"

type RouteParams = { params: Promise<{ token: string; file: string }> }

// GET /api/public/[token]/files/[file]
// An uploaded file, without a session, only while the public page's current
// icon, cover, image sources or link addresses show it. `file` is the opaque
// name buildPublicDocument gave it (key and extension, public-file-key.ts),
// never an upload path. Every other name answers like an unknown link, but
// is not counted against the client: stale pictures of a page that changed
// must not lock its readers out.
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { token, file } = await params
    const lookup = await lookupPublicDocument(token, request.headers)
    if (lookup.status === "rate-limited") return publicTooManyRequests(lookup.retryAfterSeconds)
    if (lookup.status === "not-found") return publicNotFound()

    const uploadPath = typeof file === "string" ? lookup.build.files.get(file) : undefined
    if (!uploadPath) return publicNotFound()

    return (await uploadedFileResponse(uploadPath)) ?? publicNotFound()
  } catch (error) {
    logPublicError("Public file error", error)
    return publicServerError()
  }
}
