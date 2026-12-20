"use client"

import { useState } from "react"
import { toast } from "sonner"
import { ImageIcon, Smile, X, Upload, Share2, Download } from "lucide-react"
import { IconPicker } from "./icon-picker"
import { ImageUploadDialog } from "./image-upload-dialog"
import { ShareDialog } from "./share-dialog"
import { Title } from "./title"
import { PageIcon, parseIcon } from "./page-icon"
import { useSidebar } from "@/stores/use-sidebar"
import { exportAsHTML, exportAsPDF } from "@/lib/export"
import { SaveIndicator } from "@/components/save-indicator"
import type { SaveStatus } from "@/lib/save-queue"

interface ToolbarProps {
  document: {
    id: string
    title: string
    icon: string | null
    coverImage: string | null
  }
  /** Returns the content as the editor shows it right now (for export). */
  getContent: () => unknown
  onUpdate: (updates: Record<string, unknown>) => void
  /** Whether the user may manage who the page is shared with. */
  canShare?: boolean
  /** State of the content save; omitted on pages the user cannot edit. */
  saveStatus?: SaveStatus
}

export function Toolbar({
  document,
  getContent,
  onUpdate,
  canShare = true,
  saveStatus,
}: ToolbarProps) {
  const [showIconPicker, setShowIconPicker] = useState(false)
  const [showIconImageUpload, setShowIconImageUpload] = useState(false)
  const [showCoverUpload, setShowCoverUpload] = useState(false)
  const [showShareDialog, setShowShareDialog] = useState(false)
  const [showExport, setShowExport] = useState(false)
  const [exporting, setExporting] = useState(false)
  const setTitleOverride = useSidebar((s) => s.setTitleOverride)

  return (
    <div className="relative pb-4 pt-10">
      {/* Top-right toolbar actions: export (all roles) and share (owner only) */}
      <div className="absolute right-0 top-10 z-10 flex items-center gap-2">
        {saveStatus && <SaveIndicator status={saveStatus} />}
        <div className="relative">
          <button
            onClick={() => setShowExport((v) => !v)}
            aria-label="Dışa aktar"
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-foreground/5 px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-all hover:bg-foreground/10 hover:text-foreground active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            Dışa Aktar
          </button>
          {showExport && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowExport(false)} />
              <div className="animate-scale-in absolute right-0 top-full z-20 mt-1.5 w-48 overflow-hidden rounded-xl border border-border/60 bg-popover p-1 shadow-xl">
                <button
                  disabled={exporting}
                  onClick={async () => {
                    setExporting(true)
                    try {
                      await exportAsHTML({ ...document, content: getContent() })
                    } catch {
                      toast.error("Dışa aktarma başarısız.")
                    } finally {
                      setExporting(false)
                      setShowExport(false)
                    }
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-[13px] transition-colors hover:bg-foreground/5 disabled:opacity-50"
                >
                  HTML olarak indir
                </button>
                <button
                  disabled={exporting}
                  onClick={async () => {
                    setExporting(true)
                    try {
                      await exportAsPDF({ ...document, content: getContent() })
                    } catch {
                      toast.error("Dışa aktarma başarısız.")
                    } finally {
                      setExporting(false)
                      setShowExport(false)
                    }
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-[13px] transition-colors hover:bg-foreground/5 disabled:opacity-50"
                >
                  PDF olarak kaydet
                </button>
              </div>
            </>
          )}
        </div>
        {canShare && (
          <button
            onClick={() => setShowShareDialog(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition-all hover:bg-accent/20 active:scale-95"
          >
            <Share2 className="h-3.5 w-3.5" />
            Paylaş
          </button>
        )}
      </div>

      <div className="group relative">
        {/* Sayfa ikonu (emoji veya görsel) */}
        {document.icon ? (
          <div className="group/icon relative mb-4 inline-block">
            <button
              onClick={() => {
                const parsed = parseIcon(document.icon)
                if (parsed.type === "image") {
                  setShowIconImageUpload(true)
                } else {
                  setShowIconPicker(true)
                }
              }}
              className="transition-transform duration-150 hover:scale-110 active:scale-95"
            >
              <PageIcon icon={document.icon} size={64} />
            </button>
            <button
              onClick={() => onUpdate({ icon: null })}
              aria-label="İkonu kaldır"
              className="absolute -right-1.5 -top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-border bg-popover text-muted-foreground shadow-md opacity-0 transition-all hover:text-foreground group-hover/icon:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}

        {/* Hover aksiyonları */}
        <div className="flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          {!document.icon && (
            <>
              <button
                onClick={() => setShowIconPicker(true)}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                <Smile className="h-3.5 w-3.5" />
                <span>Emoji İkon</span>
              </button>
              <button
                onClick={() => setShowIconImageUpload(true)}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Görsel İkon</span>
              </button>
            </>
          )}
          {!document.coverImage && (
            <button
              onClick={() => setShowCoverUpload(true)}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Kapak Ekle</span>
            </button>
          )}
        </div>
      </div>

      <Title
        initialTitle={document.title}
        onChange={(title) => onUpdate({ title })}
        onInstantChange={(title) => setTitleOverride(document.id, title)}
      />

      {/* Emoji ikon seçici */}
      {showIconPicker && (
        <IconPicker
          onSelect={(icon) => {
            onUpdate({ icon: icon || null })
            setShowIconPicker(false)
          }}
          onClose={() => setShowIconPicker(false)}
        />
      )}

      {/* Görsel ikon yükleme */}
      {showIconImageUpload && (
        <ImageUploadDialog
          title="Görsel İkon Yükle"
          onSelect={(url) => {
            onUpdate({ icon: url })
            setShowIconImageUpload(false)
          }}
          onClose={() => setShowIconImageUpload(false)}
        />
      )}

      {/* Kapak görseli yükleme */}
      {showCoverUpload && (
        <ImageUploadDialog
          title="Kapak Görseli Ekle"
          onSelect={(url) => {
            onUpdate({ coverImage: url })
            setShowCoverUpload(false)
          }}
          onClose={() => setShowCoverUpload(false)}
        />
      )}

      {/* Paylaşım dialogu */}
      {showShareDialog && (
        <ShareDialog
          documentId={document.id}
          onClose={() => setShowShareDialog(false)}
        />
      )}
    </div>
  )
}
