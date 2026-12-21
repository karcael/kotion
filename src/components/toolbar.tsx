"use client"

import { useState } from "react"
import { ImageIcon, SmilePlus, Upload, X } from "lucide-react"
import { IconPicker } from "./icon-picker"
import { ImageUploadDialog } from "./image-upload-dialog"
import { Title } from "./title"
import { PageIcon, parseIcon } from "./page-icon"
import { Button } from "@/components/ui/button"
import { useSidebar } from "@/stores/use-sidebar"

interface ToolbarProps {
  document: {
    id: string
    title: string
    icon: string | null
    coverImage: string | null
  }
  onUpdate: (updates: Record<string, unknown>) => void
  /** When false the header only shows the icon and the title. */
  canEdit: boolean
}

// Shown on hover, on keyboard focus and always on touch screens.
const revealClass =
  "opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"

/** Head of the page: its icon, the controls to add an icon or cover, the title. */
export function Toolbar({ document, onUpdate, canEdit }: ToolbarProps) {
  const [showIconPicker, setShowIconPicker] = useState(false)
  const [showIconImageUpload, setShowIconImageUpload] = useState(false)
  const [showCoverUpload, setShowCoverUpload] = useState(false)
  const setTitleOverride = useSidebar((s) => s.setTitleOverride)

  return (
    <div className="group pb-4 pt-8">
      {document.icon && !canEdit && (
        <div className="mb-3">
          <PageIcon icon={document.icon} size={56} />
        </div>
      )}

      {canEdit && (
        <>
          {document.icon && (
            <div className="group/icon relative mb-3 inline-block">
              <button
                type="button"
                aria-label="İkonu Değiştir"
                onClick={() => {
                  if (parseIcon(document.icon).type === "image") {
                    setShowIconImageUpload(true)
                  } else {
                    setShowIconPicker(true)
                  }
                }}
                className="block rounded-lg transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                <PageIcon icon={document.icon} size={56} />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ icon: null })}
                aria-label="İkonu Kaldır"
                title="İkonu Kaldır"
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-popover text-muted-foreground opacity-0 shadow-md transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/icon:opacity-100 pointer-coarse:opacity-100"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}

          {(!document.icon || !document.coverImage) && (
            <div className={`-ml-2 mb-1 flex flex-wrap items-center gap-1 ${revealClass}`}>
              {!document.icon && (
                <>
                  <Button variant="ghost" size="sm" icon={SmilePlus} className="text-muted-foreground" onClick={() => setShowIconPicker(true)}>
                    İkon Ekle
                  </Button>
                  <Button variant="ghost" size="sm" icon={Upload} className="text-muted-foreground" onClick={() => setShowIconImageUpload(true)}>
                    İkon Görseli Yükle
                  </Button>
                </>
              )}
              {!document.coverImage && (
                <Button variant="ghost" size="sm" icon={ImageIcon} className="text-muted-foreground" onClick={() => setShowCoverUpload(true)}>
                  Kapak Ekle
                </Button>
              )}
            </div>
          )}
        </>
      )}

      <Title
        initialTitle={document.title}
        readOnly={!canEdit}
        onChange={(title) => onUpdate({ title })}
        onInstantChange={(title) => setTitleOverride(document.id, title)}
      />

      {showIconPicker && (
        <IconPicker
          onSelect={(icon) => {
            onUpdate({ icon: icon || null })
            setShowIconPicker(false)
          }}
          onClose={() => setShowIconPicker(false)}
        />
      )}

      {showIconImageUpload && (
        <ImageUploadDialog
          title="İkon Görseli Yükle"
          onSelect={(url) => {
            onUpdate({ icon: url })
            setShowIconImageUpload(false)
          }}
          onClose={() => setShowIconImageUpload(false)}
        />
      )}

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
    </div>
  )
}
