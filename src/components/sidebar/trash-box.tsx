"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { AlertCircle, Search, SearchX, Trash2, Undo, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { useSidebar } from "@/stores/use-sidebar"
import { ConfirmModal } from "@/components/confirm-modal"
import { PageIcon } from "@/components/page-icon"
import { Modal } from "@/components/ui/modal"
import { IconButton } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { TRASH_RETENTION_DAYS } from "@/lib/trash-policy"
import { displayTitle } from "@/lib/page-title"
import { foldForSearch } from "@/lib/text-fold"

interface TrashDocument {
  id: string
  title: string
  icon: string | null
}

interface TrashBoxProps {
  onClose: () => void
}

function TrashMessage({
  icon: Icon,
  children,
}: {
  icon: LucideIcon
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
      <Icon className="h-6 w-6" aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}

export function TrashBox({ onClose }: TrashBoxProps) {
  const params = useParams()
  const router = useRouter()
  const { refresh } = useSidebar()
  const [documents, setDocuments] = useState<TrashDocument[]>([])
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const fetchTrash = async () => {
    try {
      const res = await fetch("/api/documents?archived=true")
      if (!res.ok) throw new Error(`Trash request failed with status ${res.status}`)
      const data = await res.json()
      setDocuments(Array.isArray(data) ? data : [])
      setLoadFailed(false)
    } catch (error) {
      console.error("Failed to fetch trash:", error)
      setLoadFailed(true)
      toast.error("Çöp kutusu yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list once on open
    fetchTrash()
  }, [])

  const handleRestore = async (id: string) => {
    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: false }),
      })
      if (!res.ok) {
        toast.error("Sayfa geri yüklenemedi.")
        return
      }
      toast.success("Sayfa geri yüklendi.")
      refresh()
      fetchTrash()
    } catch {
      toast.error("Sayfa geri yüklenemedi.")
    }
  }

  const handleDelete = async (id: string) => {
    setConfirmId(null)
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" })
      if (!res.ok) {
        toast.error("Sayfa silinemedi.")
        return
      }
      toast.success("Sayfa kalıcı olarak silindi.")
      // If the deleted page is the one on screen, do not leave the user on it.
      if (params?.documentId === id) {
        router.push("/documents")
      }
      refresh()
      fetchTrash()
    } catch {
      toast.error("Sayfa silinemedi.")
    }
  }

  const term = foldForSearch(search.trim())
  const filtered = term
    ? documents.filter((doc) => foldForSearch(displayTitle(doc.title)).includes(term))
    : documents

  let body: React.ReactNode
  if (loading) {
    body = (
      <div className="flex flex-col gap-1.5 py-1" aria-hidden="true">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-9 animate-pulse rounded-md bg-foreground/5" />
        ))}
      </div>
    )
  } else if (documents.length === 0) {
    body = loadFailed ? (
      <TrashMessage icon={AlertCircle}>Çöp kutusu yüklenemedi.</TrashMessage>
    ) : (
      <TrashMessage icon={Trash2}>Çöp kutusu boş.</TrashMessage>
    )
  } else if (filtered.length === 0) {
    body = <TrashMessage icon={SearchX}>Sonuç bulunamadı.</TrashMessage>
  } else {
    body = (
      <ul className="flex flex-col gap-px">
        {filtered.map((doc) => (
          <li
            key={doc.id}
            className="flex min-h-9 items-center gap-2.5 rounded-md py-0.5 pl-3 pr-1 text-sm transition-colors hover:bg-foreground/[0.04]"
          >
            <PageIcon icon={doc.icon} size={16} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">{displayTitle(doc.title)}</span>
            <IconButton
              label="Geri Yükle"
              icon={Undo}
              size="sm"
              onClick={() => handleRestore(doc.id)}
            />
            <IconButton
              label="Kalıcı Olarak Sil"
              icon={Trash2}
              size="sm"
              onClick={() => setConfirmId(doc.id)}
              className="text-danger hover:bg-danger/10 hover:text-danger"
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <Modal
        id="trash"
        title="Çöp Kutusu"
        description={`Çöp kutusundaki sayfalar ${TRASH_RETENTION_DAYS} gün sonra kalıcı olarak silinir.`}
        onClose={onClose}
        flush
        // Anchored near the top so the panel does not jump while filtering.
        placement="top"
      >
        <div className="px-6 pb-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Silinen sayfaları ara..."
              aria-label="Silinen Sayfaları Ara"
              autoComplete="off"
              data-autofocus=""
              className="pl-8"
            />
          </div>
        </div>

        <div
          className="max-h-64 overflow-y-auto border-t border-border px-3 py-2"
          aria-busy={loading}
        >
          {body}
        </div>
      </Modal>

      {/* Rendered beside the trash dialog, not inside it, so its Escape and
          clicks never reach the dialog underneath. */}
      {confirmId && (
        <ConfirmModal
          message="Bu sayfayı kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz."
          confirmLabel="Kalıcı Olarak Sil"
          onConfirm={() => handleDelete(confirmId)}
          onCancel={() => setConfirmId(null)}
        />
      )}
    </>
  )
}
