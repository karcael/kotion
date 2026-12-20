import { Check, CloudOff, GitCompareArrows, Loader2, type LucideIcon } from "lucide-react"
import type { SaveStatus } from "@/lib/save-queue"

const VIEW: Record<
  SaveStatus,
  { icon: LucideIcon; label: string; tone: string; spin?: boolean }
> = {
  saved: { icon: Check, label: "Kaydedildi", tone: "text-muted-foreground" },
  pending: { icon: Loader2, label: "Kaydediliyor", tone: "text-muted-foreground", spin: true },
  saving: { icon: Loader2, label: "Kaydediliyor", tone: "text-muted-foreground", spin: true },
  retrying: { icon: CloudOff, label: "Kaydedilemedi, yeniden denenecek.", tone: "text-danger" },
  paused: { icon: CloudOff, label: "Oturum bekleniyor.", tone: "text-danger" },
  conflict: { icon: GitCompareArrows, label: "Sayfa başka bir yerde değişti.", tone: "text-danger" },
}

/**
 * Always-visible state of the page's content save. On a phone only the icon
 * is drawn while saving works; a problem always shows its text.
 */
export function SaveIndicator({ status }: { status: SaveStatus }) {
  const { icon: Icon, label, tone, spin } = VIEW[status]
  const calm = tone === "text-muted-foreground"
  return (
    <span
      role="status"
      aria-live="polite"
      title={label}
      className={`flex min-w-0 items-center gap-1.5 px-1.5 text-[13px] ${tone}`}
    >
      <Icon
        className={`h-4 w-4 shrink-0 ${spin ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      <span className={calm ? "max-md:sr-only" : "truncate max-md:max-w-36"}>{label}</span>
    </span>
  )
}
