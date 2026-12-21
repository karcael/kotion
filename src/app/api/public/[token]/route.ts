import { NextResponse } from "next/server"
import { logPublicError, lookupPublicDocument } from "@/lib/public-document"
import {
  PUBLIC_HEADERS,
  publicNotFound,
  publicServerError,
  publicTooManyRequests,
} from "@/lib/public-response"

type RouteParams = { params: Promise<{ token: string }> }

// GET /api/public/[token]
// The public page's content for anyone with the link, without a session:
// title, icon, cover and content, nothing else.
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { token } = await params
    const lookup = await lookupPublicDocument(token, request.headers)
    if (lookup.status === "rate-limited") return publicTooManyRequests(lookup.retryAfterSeconds)
    if (lookup.status === "not-found") return publicNotFound()

    const { title, icon, coverImage, content } = lookup.build.document
    return NextResponse.json({ title, icon, coverImage, content }, { headers: PUBLIC_HEADERS })
  } catch (error) {
    logPublicError("Public page read error", error)
    return publicServerError()
  }
}
