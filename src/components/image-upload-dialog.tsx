"use client"

import { useCallback, useRef, useState } from "react"
import { ImageIcon, Link2, Loader2, Upload, type LucideIcon } from "lucide-react"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface ImageUploadDialogProps {
  onSelect: (url: string) => void
  onClose: () => void
  title?: string
}

type Tab = "upload" | "url"

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "upload", label: "Dosya Yükle", icon: Upload },
  { id: "url", label: "URL ile Ekle", icon: Link2 },
]

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"]
const MAX_FILE_SIZE = 5 * 1024 * 1024

export function ImageUploadDialog({
  onSelect,
  onClose,
  title = "Görsel Ekle",
}: ImageUploadDialogProps) {
  const [tab, setTab] = useState<Tab>("upload")
  // Set when a tab is chosen with a click or Enter, so the address field
  // takes focus; moving between tabs with the arrow keys leaves it alone.
  const [focusPanel, setFocusPanel] = useState(false)
  const [url, setUrl] = useState("")
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})

  const selectTab = (next: Tab, moveFocus: boolean) => {
    setTab(next)
    setFocusPanel(moveFocus)
    setError("")
  }

  const handleTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    const index = TABS.findIndex((t) => t.id === tab)
    const step = e.key === "ArrowRight" ? 1 : -1
    const next = TABS[(index + step + TABS.length) % TABS.length].id
    selectTab(next, false)
    tabRefs.current[next]?.focus()
  }

  const handleFileUpload = useCallback(
    async (file: File) => {
      setError("")

      if (!ALLOWED_TYPES.includes(file.type)) {
        setError("Sadece JPEG, PNG, GIF ve WebP desteklenir.")
        return
      }
      if (file.size > MAX_FILE_SIZE) {
        setError("Dosya boyutu 5 MB'tan büyük olamaz.")
        return
      }

      setUploading(true)
      const formData = new FormData()
      formData.append("file", file)

      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        })
        const data = await res.json().catch(() => null)

        if (res.ok && data?.url) {
          onSelect(data.url)
        } else {
          setError(data?.error || "Görsel yüklenemedi.")
        }
      } catch {
        setError("Yükleme sırasında bir hata oluştu.")
      } finally {
        setUploading(false)
      }
    },
    [onSelect]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      // Always take the drop, so the browser never opens the file itself.
      e.preventDefault()
      setDragOver(false)
      if (uploading) return
      const file = e.dataTransfer.files[0]
      if (file) handleFileUpload(file)
    },
    [handleFileUpload, uploading]
  )

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    onSelect(url.trim())
  }

  return (
    <Modal id="image-upload" title={title} onClose={onClose}>
      <div
        role="tablist"
        aria-label="Görsel Kaynağı"
        className="mb-4 flex gap-1 rounded-lg bg-foreground/[0.04] p-1"
      >
        {TABS.map((t) => {
          const selected = tab === t.id
          return (
            <Button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el
              }}
              role="tab"
              id={`image-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`image-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              variant={selected ? "soft" : "ghost"}
              size="sm"
              icon={t.icon}
              onClick={() => selectTab(t.id, true)}
              onKeyDown={handleTabKeyDown}
              className="flex-1"
            >
              {t.label}
            </Button>
          )
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-3 animate-slide-down rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </div>
      )}

      {tab === "upload" && (
        <div
          role="tabpanel"
          id="image-panel-upload"
          aria-labelledby="image-tab-upload"
        >
          <button
            type="button"
            data-autofocus=""
            aria-busy={uploading}
            aria-disabled={uploading}
            onClick={() => {
              if (!uploading) fileInputRef.current?.click()
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={cn(
              "flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
              uploading
                ? "cursor-wait border-border"
                : dragOver
                  ? "border-accent bg-accent-soft"
                  : "border-border hover:border-accent hover:bg-foreground/[0.02]"
            )}
          >
            {uploading ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-accent" aria-hidden="true" />
                <span className="mt-3 text-sm font-medium">Yükleniyor...</span>
              </>
            ) : (
              <>
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft">
                  <ImageIcon
                    className="h-6 w-6 text-accent"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </span>
                <span className="text-sm font-medium">
                  Dosya seçmek için tıkla veya dosyayı buraya sürükle.
                </span>
                <span className="mt-1 text-xs text-muted-foreground">
                  JPEG, PNG, GIF veya WebP (en fazla 5 MB)
                </span>
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Clear the field so choosing the same file again still fires.
              e.target.value = ""
              if (file) handleFileUpload(file)
            }}
          />
        </div>
      )}

      {tab === "url" && (
        <form
          role="tabpanel"
          id="image-panel-url"
          aria-labelledby="image-tab-url"
          onSubmit={handleUrlSubmit}
          className="flex flex-col gap-3"
        >
          <Input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://ornek.com/gorsel.png"
            aria-label="Görsel URL'si"
            autoFocus={focusPanel}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!url.trim()}
            className="w-full"
          >
            Görseli Ekle
          </Button>
        </form>
      )}
    </Modal>
  )
}
