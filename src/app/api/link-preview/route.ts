import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { createRateLimiter } from "@/lib/rate-limit"
import { readJsonObject } from "@/lib/validation"
import { MAX_URL_LENGTH, displayHost } from "@/lib/link-preview/address-rules"
import {
  PREVIEW_MAX_RUNNING,
  createPreviewSlots,
  fetchLinkPreview,
} from "@/lib/link-preview/fetch-preview"
import { nodeNetwork } from "@/lib/link-preview/node-network"

// Each preview makes the server open a connection elsewhere; a user gets a
// generous number for normal pasting, not enough to use the server as a
// crawler.
const limiter = createRateLimiter({ limit: 30, windowMs: 60 * 1000 })

// Server-wide: however many users paste links, only a few previews hold
// connections at once. The rest get the card without extra values.
const slots = createPreviewSlots(PREVIEW_MAX_RUNNING)

const NO_STORE = { "Cache-Control": "no-store" }

/**
 * Reads the title, description and picture of a web page for a link card.
 * When the page cannot be read the answer still carries the address and the
 * host name, so the card works without the extra values. Addresses the
 * server must not open are refused without saying why.
 */
export async function POST(request: Request) {
  try {
    const user = await getSession()
    if (!user) {
      return NextResponse.json(
        { error: "Oturum bulunamadı. Lütfen tekrar giriş yap." },
        { status: 401 }
      )
    }

    const attempt = limiter.hit(user.id)
    if (!attempt.allowed) {
      return NextResponse.json(
        { error: "Çok fazla bağlantı önizlemesi istedin. Biraz sonra tekrar dene." },
        {
          status: 429,
          headers: { ...NO_STORE, "Retry-After": String(attempt.retryAfterSeconds) },
        }
      )
    }

    const body = await readJsonObject(request)
    const url = body?.url
    if (typeof url !== "string" || !url.trim() || url.length > MAX_URL_LENGTH) {
      return NextResponse.json(
        { error: "Geçerli bir bağlantı adresi gönder." },
        { status: 400, headers: NO_STORE }
      )
    }

    const outcome = await fetchLinkPreview(url, { network: nodeNetwork, slots })
    if (outcome.status === "refused") {
      return NextResponse.json(
        { error: "Bu adres açılamıyor." },
        { status: 400, headers: NO_STORE }
      )
    }

    const host = displayHost(outcome.url)
    if (outcome.status === "unreadable") {
      return NextResponse.json({ url: outcome.url, site: host }, { headers: NO_STORE })
    }

    const { title, description, image, site } = outcome.meta
    return NextResponse.json(
      { url: outcome.url, title, description, image, site: site ?? host },
      { headers: NO_STORE }
    )
  } catch (error) {
    // Only our own failures land here; fetchLinkPreview never throws with
    // remote details, and nothing remote is sent back.
    console.error("Link preview error:", error)
    return NextResponse.json(
      { error: "Bağlantı önizlemesi alınamadı." },
      { status: 500, headers: NO_STORE }
    )
  }
}
