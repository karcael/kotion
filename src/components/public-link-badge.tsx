"use client"

import { useEffect, useState } from "react"
import { Globe } from "lucide-react"
import { cn } from "@/lib/utils"

/** The owner's view of a page's public link (GET /api/documents/[id]/public-link). */
export interface PublicLinkState {
  enabled: boolean
  /** Full address of the public page; null while the link is off. */
  url: string | null
  since: string | null
}

const OFF: PublicLinkState = { enabled: false, url: null, since: null }

/** Reads the answer of the public-link route into a state; null when it is not one. */
export function toPublicLinkState(data: unknown): PublicLinkState | null {
  if (!data || typeof data !== "object") return null
  const value = data as Record<string, unknown>
  if (typeof value.enabled !== "boolean") return null
  if (!value.enabled) return OFF
  // The server builds the address from the forwarded host; the path is the
  // fallback when it could not.
  const url =
    typeof value.url === "string"
      ? value.url
      : typeof value.path === "string" && value.path.startsWith("/p/")
        ? `${window.location.origin}${value.path}`
        : null
  return {
    enabled: true,
    url,
    since: typeof value.since === "string" ? value.since : null,
  }
}

/**
 * Whether the page has a public link, for the owner's indicator. Asks once
 * per page; `set` lets the share dialog report a change. Only the owner of
 * the tree may ask (`canShare`); for everyone else it stays false.
 */
export function usePublicLinkEnabled(
  documentId: string,
  canShare: boolean
): [boolean, (enabled: boolean) => void] {
  const [state, setState] = useState<{ id: string; enabled: boolean }>({
    id: documentId,
    enabled: false,
  })

  useEffect(() => {
    if (!canShare) return
    let cancelled = false
    fetch(`/api/documents/${documentId}/public-link`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const parsed = toPublicLinkState(data)
        if (!cancelled && parsed) setState({ id: documentId, enabled: parsed.enabled })
      })
      .catch((error) => {
        // Only the indicator depends on this; the share dialog asks again.
        console.error("Failed to load the public link state:", error)
      })
    return () => {
      cancelled = true
    }
  }, [documentId, canShare])

  // A value read for another page never shows on this one.
  const enabled = canShare && state.id === documentId && state.enabled
  return [enabled, (value) => setState({ id: documentId, enabled: value })]
}

/** Shown to the owner next to the share button while the page is public. */
export function PublicLinkBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 rounded-md bg-accent-soft px-2 py-1 text-[13px] font-medium text-accent",
        className
      )}
      title="Bu sayfa herkese açık bir bağlantıyla okunabiliyor."
    >
      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="max-md:sr-only">Herkese Açık</span>
    </span>
  )
}
