"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Undo, Trash2, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { useSidebar } from "@/stores/use-sidebar"
import { ConfirmModal } from "@/components/confirm-modal"

interface BannerProps {
  documentId: string
  onRestore: () => void
}

export function Banner({ documentId, onRestore }: BannerProps) {
  const router = useRouter()
  const { refresh } = useSidebar()
  const [confirming, setConfirming] = useState(false)

  const handleDelete = async () => {
    setConfirming(false)
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        toast.error("Sayfa silinemedi.")
        return
      }
      toast.success("Sayfa kalıcı olarak silindi.")
      refresh()
      router.push("/documents")
    } catch {
      toast.error("Sayfa silinemedi.")
    }
  }

  return (
    <div
      role="status"
      className="flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 bg-destructive px-4 py-2 text-sm text-destructive-foreground"
    >
      <p className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        Bu sayfa çöp kutusunda.
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRestore}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white/20 px-3 text-[13px] font-medium transition-colors hover:bg-white/30 pointer-coarse:h-10"
        >
          <Undo className="h-3.5 w-3.5" aria-hidden="true" />
          Geri Yükle
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/40 px-3 text-[13px] font-medium transition-colors hover:bg-white/15 pointer-coarse:h-10"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Kalıcı Olarak Sil
        </button>
      </div>

      {confirming && (
        <ConfirmModal
          message="Bu sayfayı kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz."
          confirmLabel="Kalıcı Olarak Sil"
          onConfirm={handleDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
