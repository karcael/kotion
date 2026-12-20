"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Download, FileCode, FileText, MoreHorizontal, Share2 } from "lucide-react"
import { ShareDialog } from "./share-dialog"
import { SaveIndicator } from "./save-indicator"
import { Button, IconButton } from "@/components/ui/button"
import { Menu, MenuItem } from "@/components/ui/menu"
import { exportAsHTML, exportAsPDF } from "@/lib/export"
import type { SaveStatus } from "@/lib/save-queue"

interface DocumentActionsProps {
  document: {
    id: string
    title: string
    icon: string | null
    coverImage: string | null
  }
  /** Returns the content as the editor shows it right now (for export). */
  getContent: () => unknown
  /** Whether the user may manage who the page is shared with. */
  canShare: boolean
  /** State of the content save; omitted on pages the user cannot edit. */
  saveStatus?: SaveStatus
}

/** The open page's controls in the top bar: save state, export and share. */
export function DocumentActions({
  document,
  getContent,
  canShare,
  saveStatus,
}: DocumentActionsProps) {
  const [showShare, setShowShare] = useState(false)
  const [exporting, setExporting] = useState(false)

  const runExport = async (exporter: typeof exportAsHTML) => {
    if (exporting) return
    setExporting(true)
    try {
      await exporter({ ...document, content: getContent() })
    } catch (error) {
      console.error("Export failed:", error)
      toast.error("Sayfa dışa aktarılamadı.")
    } finally {
      setExporting(false)
    }
  }

  const exportItems = (
    <>
      <MenuItem icon={FileCode} disabled={exporting} onSelect={() => runExport(exportAsHTML)}>
        HTML Olarak İndir
      </MenuItem>
      <MenuItem icon={FileText} disabled={exporting} onSelect={() => runExport(exportAsPDF)}>
        PDF Olarak Kaydet
      </MenuItem>
    </>
  )

  return (
    <>
      {saveStatus && <SaveIndicator status={saveStatus} />}

      {/* Desktop: labelled buttons */}
      <div className="flex items-center gap-1 max-md:hidden">
        <Menu
          label="Dışa Aktar"
          trigger={(props) => (
            <Button {...props} variant="ghost" size="sm" icon={Download}>
              Dışa Aktar
            </Button>
          )}
        >
          {exportItems}
        </Menu>
        {canShare && (
          <Button variant="soft" size="sm" icon={Share2} onClick={() => setShowShare(true)}>
            Paylaş
          </Button>
        )}
      </div>

      {/* Phone: icon buttons, export behind the menu */}
      <div className="flex items-center md:hidden">
        {canShare && (
          <IconButton
            label="Paylaş"
            icon={Share2}
            onClick={() => setShowShare(true)}
            className="h-11 w-11 text-accent"
            iconClassName="h-5 w-5"
          />
        )}
        <Menu
          label="Diğer İşlemler"
          trigger={(props) => (
            <IconButton
              {...props}
              label="Diğer İşlemler"
              icon={MoreHorizontal}
              className="h-11 w-11 text-foreground"
              iconClassName="h-5 w-5"
            />
          )}
        >
          {exportItems}
        </Menu>
      </div>

      {showShare && (
        <ShareDialog documentId={document.id} onClose={() => setShowShare(false)} />
      )}
    </>
  )
}
