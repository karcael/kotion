"use client"

import { useState } from "react"
import { History, Loader2 } from "lucide-react"
import { formatRelativeTime } from "@/lib/format-relative-time"
import { DialogFrame } from "@/components/dialog-frame"

interface RecoveryDialogProps {
  /** ISO timestamp of the local copy, if known. */
  savedAt: string | null
  /** Replace the page content with the local copy. Resolves when done. */
  onRestore: () => Promise<void>
  /** Keep the current page and delete the local copy. */
  onDiscard: () => void
  /** Close without deciding; the copy is kept and offered again next time. */
  onPostpone: () => void
}

/**
 * Asks what to do with an unsaved local copy when the page has changed on the
 * server since the copy was written. Deliberately has no Escape or backdrop
 * dismissal: both outcomes replace or delete content, so the choice is explicit.
 */
export function RecoveryDialog({
  savedAt,
  onRestore,
  onDiscard,
  onPostpone,
}: RecoveryDialogProps) {
  const [restoring, setRestoring] = useState(false)

  const handleRestore = async () => {
    setRestoring(true)
    try {
      await onRestore()
    } finally {
      setRestoring(false)
    }
  }

  const when = savedAt ? ` (${formatRelativeTime(new Date(savedAt))})` : ""

  return (
    <DialogFrame
      id="recovery"
      icon={History}
      size="lg"
      title="Kaydedilmemiş Bir Yedek Bulundu"
      description={`Bu sayfanın bu tarayıcıda kaydedilmemiş bir yedeği var${when}. Sayfa o zamandan beri değişmiş olabilir. Yedeği geri yüklersen sayfanın şu anki içeriğinin yerine geçer.`}
    >
      <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-3">
        <button
          type="button"
          onClick={onPostpone}
          disabled={restoring}
          className="mr-auto rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
        >
          Sonra Karar Ver
        </button>
        <button
          type="button"
          onClick={handleRestore}
          disabled={restoring}
          className="flex items-center gap-2 rounded-xl border border-border px-3.5 py-2 text-sm font-medium transition-colors hover:bg-foreground/5 disabled:opacity-50"
        >
          {restoring && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          Yedeği Geri Yükle
        </button>
        <button
          type="button"
          onClick={onDiscard}
          disabled={restoring}
          autoFocus
          className="rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-accent-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
        >
          Güncel Sayfayı Koru
        </button>
      </div>
    </DialogFrame>
  )
}
