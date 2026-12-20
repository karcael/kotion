import { Check, CloudOff, GitCompareArrows, Loader2, type LucideIcon } from "lucide-react"
import type { SaveStatus } from "@/lib/save-queue"

const VIEW: Record<
  SaveStatus,
  { icon: LucideIcon; label: string; tone: string; spin?: boolean }
> = {
  saved: { icon: Check, label: "Kaydedildi", tone: "text-muted-foreground" },
  pending: { icon: Loader2, label: "Kaydediliyor", tone: "text-muted-foreground", spin: true },
  saving: { icon: Loader2, label: "Kaydediliyor", tone: "text-muted-foreground", spin: true },
  retrying: { icon: CloudOff, label: "Kaydedilemedi, Yeniden Denenecek", tone: "text-destructive" },
  paused: { icon: CloudOff, label: "Oturum Bekleniyor", tone: "text-destructive" },
  conflict: { icon: GitCompareArrows, label: "Sayfa Başka Yerde Değişti", tone: "text-destructive" },
}

/** Always-visible state of the page's content save. */
export function SaveIndicator({ status }: { status: SaveStatus }) {
  const { icon: Icon, label, tone, spin } = VIEW[status]
  return (
    <span
      role="status"
      aria-live="polite"
      className={`flex items-center gap-1.5 px-1 text-xs font-medium ${tone}`}
    >
      <Icon
        className={`h-3.5 w-3.5 ${spin ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      {label}
    </span>
  )
}
