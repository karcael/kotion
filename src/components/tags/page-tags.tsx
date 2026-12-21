"use client"

import { useEffect, useRef, useState } from "react"
import { Tag } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Popover } from "@/components/ui/popover"
import { useSearch } from "@/stores/use-search"
import { useTags } from "@/stores/use-tags"
import { TagChip } from "./tag-parts"
import { TagPicker } from "./tag-picker"

/**
 * The user's own tags on a page, shown under the title, with the "Etiket
 * Ekle" control. Tags are personal, so viewers of a shared page see and edit
 * only theirs. The page does not mount this for pages in the trash.
 */
export function PageTags({ documentId }: { documentId: string }) {
  const tags = useTags((s) => s.tags)
  const loaded = useTags((s) => s.loaded)
  const pageTagIds = useTags((s) => s.pageTags[documentId])
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    void useTags.getState().loadPageTags(documentId)
  }, [documentId])

  useEffect(() => {
    if (!loaded) void useTags.getState().load()
  }, [loaded])

  // Follows the tag list order (Turkish alphabetical); ids of tags deleted
  // in another tab drop out once the list is reloaded.
  const ids = new Set(pageTagIds ?? [])
  const current = tags.filter((t) => ids.has(t.id))

  const remove = (tagId: string) => {
    const latest = useTags.getState().pageTags[documentId] ?? []
    void useTags.getState().setPageTags(
      documentId,
      latest.filter((id) => id !== tagId)
    )
  }

  const openSearch = (tagId: string) => {
    useTags.getState().setSearchTagId(tagId)
    useSearch.getState().open()
  }

  return (
    <div
      className="group/tags -mt-2 mb-4 flex min-h-7 flex-wrap items-center gap-1.5"
      aria-label="Etiketler"
      role="group"
    >
      {current.map((tag) => (
        <TagChip
          key={tag.id}
          name={tag.name}
          color={tag.color}
          onOpen={() => openSearch(tag.id)}
          onRemove={() => remove(tag.id)}
        />
      ))}
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        icon={Tag}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "-ml-2 h-7 cursor-pointer text-muted-foreground",
          // Without tags the control stays out of the way until the row is
          // hovered or focused; on touch screens it is always there.
          current.length === 0 &&
            !open &&
            "opacity-0 transition-opacity group-hover/tags:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
          current.length > 0 && "ml-0"
        )}
      >
        Etiket Ekle
      </Button>
      {open && (
        <Popover
          anchor={triggerRef}
          onClose={() => setOpen(false)}
          placement="bottom-start"
          role="dialog"
          label="Etiketler"
        >
          <TagPicker documentId={documentId} />
        </Popover>
      )}
    </div>
  )
}
