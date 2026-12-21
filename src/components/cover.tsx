"use client"

import { Button } from "@/components/ui/button"
import { X } from "lucide-react"

interface CoverProps {
  url: string
  /** Omit to show the cover without the remove control. */
  onRemove?: () => void
}

export function Cover({ url, onRemove }: CoverProps) {
  return (
    <div className="group relative h-[35vh] w-full overflow-hidden">
      {/* User uploads are served as they are; the image optimizer is off (next.config.ts). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Kapak görseli"
        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-background/20 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      {onRemove && (
        <div className="absolute bottom-3 right-3 opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
          <Button size="sm" icon={X} onClick={onRemove} className="shadow-md">
            Kapağı Kaldır
          </Button>
        </div>
      )}
    </div>
  )
}
