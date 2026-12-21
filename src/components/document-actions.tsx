"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Download, Eye, FileCode, List, FileText, MoreHorizontal, Share2 } from "lucide-react"
import { ShareDialog } from "./share-dialog"
import { PublicLinkBadge, usePublicLinkEnabled } from "./public-link-badge"
import { SaveIndicator } from "./save-indicator"
import { Button, IconButton } from "@/components/ui/button"
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu"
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
  /** Shows that the user can only view this page. */
  readOnly?: boolean
  /** Whether the outline is shown for this page. */
  showOutline?: boolean
  /** Switches the outline for this page; omitted when the user cannot edit. */
  onToggleOutline?: () => void
}

/** The open page's controls in the top bar: save state, export and share. */
export function DocumentActions({
  document,
  getContent,
  canShare,
  saveStatus,
  readOnly,
  showOutline,
  onToggleOutline,
}: DocumentActionsProps) {
  const [showShare, setShowShare] = useState(false)
  const [isPublic, setIsPublic] = usePublicLinkEnabled(document.id, canShare)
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
      {readOnly && (
        <span className="flex items-center gap-1.5 rounded-md bg-foreground/[0.06] px-2 py-1 text-[13px] text-muted-foreground">
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Salt Okunur
        </span>
      )}
      {isPublic && <PublicLinkBadge />}

      {/* Desktop: labelled buttons */}
      <div className="flex items-center gap-1 max-md:hidden">
        {onToggleOutline && (
          <Button
            variant="ghost"
            size="sm"
            icon={List}
            aria-pressed={showOutline === true}
            onClick={onToggleOutline}
            className={showOutline ? "bg-foreground/[0.06]" : undefined}
          >
            İçindekiler
          </Button>
        )}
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
          {onToggleOutline && (
            <>
              <MenuItem icon={List} checked={showOutline === true} onSelect={onToggleOutline}>
                İçindekiler
              </MenuItem>
              <MenuSeparator />
            </>
          )}
          {exportItems}
        </Menu>
      </div>

      {showShare && (
        <ShareDialog
          documentId={document.id}
          onClose={() => setShowShare(false)}
          onPublicChange={setIsPublic}
        />
      )}
    </>
  )
}
