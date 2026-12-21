import { cache } from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { Clock } from "lucide-react"
import { StatusScreen } from "@/components/status-screen"
import { displayTitle } from "@/lib/page-title"
import { logPublicError, lookupPublicDocument, type PublicLookup } from "@/lib/public-document"
import { PublicDocumentView } from "./public-document-view"

type PageProps = { params: Promise<{ token: string }> }

// One lookup per request, shared by the metadata and the page.
const load = cache(async (token: string): Promise<PublicLookup> => {
  try {
    return await lookupPublicDocument(token, await headers())
  } catch (error) {
    // The original error may carry the token in its message; the error
    // screen and the server log get a generic one.
    logPublicError("Public page load error", error)
    throw new Error("The public page could not be loaded.")
  }
})

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params
  const lookup = await load(token)
  // The title is the only thing about the page that goes into the head.
  return { title: lookup.status === "ok" ? displayTitle(lookup.build.document.title) : "Kotion" }
}

/** /p/<token>: a page anyone with the link can read, without signing in. */
export default async function PublicPage({ params }: PageProps) {
  const { token } = await params
  const lookup = await load(token)

  if (lookup.status === "rate-limited") {
    return (
      <div className="h-dvh">
        <StatusScreen
          icon={Clock}
          title="Çok Fazla Deneme"
          description="Kısa sürede çok fazla geçersiz bağlantı açıldı. Biraz sonra tekrar dene."
        />
      </div>
    )
  }
  if (lookup.status === "not-found") notFound()

  return <PublicDocumentView token={token} document={lookup.build.document} />
}
