"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { ChevronRight, MoreHorizontal, Palette, Pencil, Search, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { displayTitle } from "@/lib/page-title"
import { backgroundFetch } from "@/lib/background-fetch"
import { reportUnauthorized } from "@/lib/session-check"
import { useSidebar } from "@/stores/use-sidebar"
import { useSearch } from "@/stores/use-search"
import { useTags, type TagItem } from "@/stores/use-tags"
import { IconButton } from "@/components/ui/button"
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu"
import { Item } from "@/components/sidebar/item"
import { TagDot } from "./tag-parts"
import { DeleteTagDialog, RecolorTagDialog, RenameTagDialog } from "./tag-dialogs"

interface TaggedPage {
  id: string
  title: string
  icon: string | null
}

type Dialog = { kind: "rename" | "color" | "delete"; tag: TagItem } | null

/**
 * Restores the remembered open and closed states and keeps the tag list
 * fresh: on mount, after every sidebar refresh (pages trashed, restored,
 * shared) and when the tab comes back into view. All of it runs through
 * backgroundFetch inside the store, so it never renews the session on its own.
 */
function useTagsSync() {
  const refreshKey = useSidebar((s) => s.refreshKey)

  useEffect(() => {
    void useTags.persist.rehydrate()
  }, [])

  useEffect(() => {
    void useTags.getState().load()
  }, [refreshKey])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void useTags.getState().load()
    }
    window.addEventListener("focus", onVisible)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.removeEventListener("focus", onVisible)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])
}

/** Pages with one tag, listed under it in the sidebar. */
function TagPages({ tag }: { tag: TagItem }) {
  const params = useParams()
  const refreshKey = useSidebar((s) => s.refreshKey)
  const version = useTags((s) => s.version)
  const [pages, setPages] = useState<TaggedPage[] | null>(null)
  const [failed, setFailed] = useState(false)

  // Loaded again whenever something could have changed the list, including
  // a new page count from the background refresh.
  useEffect(() => {
    const controller = new AbortController()
    backgroundFetch(`/api/tags/${encodeURIComponent(tag.id)}/documents`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          void reportUnauthorized()
          return
        }
        if (!res.ok) throw new Error(`Unexpected status ${res.status}`)
        const data: unknown = await res.json()
        if (controller.signal.aborted) return
        setPages(Array.isArray(data) ? (data as TaggedPage[]) : [])
        setFailed(false)
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        console.error("Failed to load tagged pages:", error)
        setFailed(true)
      })
    return () => controller.abort()
  }, [tag.id, tag.pageCount, version, refreshKey])

  const message = (text: string) => (
    <p className="py-1 pl-[42px] pr-2 text-xs text-muted-foreground pointer-coarse:pl-[54px]">
      {text}
    </p>
  )

  if (failed && pages === null) return message("Sayfalar yüklenemedi.")
  if (pages === null) return message("Yükleniyor...")
  if (pages.length === 0) return message("Bu etikette sayfa yok.")

  return (
    <div>
      {pages.map((page) => (
        <Item
          key={page.id}
          id={page.id}
          label={displayTitle(page.title)}
          icon={page.icon}
          level={1}
          active={params?.documentId === page.id}
          actions={false}
        />
      ))}
    </div>
  )
}

function TagRow({ tag, onDialog }: { tag: TagItem; onDialog: (d: Dialog) => void }) {
  const expanded = useTags((s) => s.expandedTags[tag.id] === true)
  const [menuOpen, setMenuOpen] = useState(false)

  const openSearch = () => {
    useTags.getState().setSearchTagId(tag.id)
    useSearch.getState().open()
  }

  return (
    <div>
      <div className="group relative flex min-h-[30px] items-center rounded-md pl-1 pr-1 text-sm text-sidebar-foreground transition-colors hover:bg-foreground/[0.05] pointer-coarse:min-h-11">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => useTags.getState().setTagExpanded(tag.id, !expanded)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 self-stretch rounded-md text-left -outline-offset-2"
        >
          <span className="flex h-6 w-5 shrink-0 items-center justify-center text-muted-foreground pointer-coarse:w-8">
            <ChevronRight
              className={cn("h-3.5 w-3.5 transition-transform duration-150", expanded && "rotate-90")}
              aria-hidden="true"
            />
          </span>
          <TagDot color={tag.color} />
          <span className="min-w-0 flex-1 truncate">{tag.name}</span>
          <span className="sr-only">, {tag.pageCount} sayfa</span>
          <span aria-hidden="true" className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {tag.pageCount}
          </span>
        </button>

        <div
          className={cn(
            "ml-1 flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100",
            menuOpen && "opacity-100"
          )}
        >
          <Menu
            label="Etiket Menüsü"
            onOpenChange={setMenuOpen}
            trigger={(props) => (
              <IconButton {...props} label="Etiket Menüsü" icon={MoreHorizontal} size="xs" />
            )}
          >
            <MenuItem icon={Search} onSelect={openSearch}>
              Aramada Göster
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Pencil} onSelect={() => onDialog({ kind: "rename", tag })}>
              Yeniden Adlandır
            </MenuItem>
            <MenuItem icon={Palette} onSelect={() => onDialog({ kind: "color", tag })}>
              Rengi Değiştir
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} tone="danger" onSelect={() => onDialog({ kind: "delete", tag })}>
              Sil
            </MenuItem>
          </Menu>
        </div>
      </div>
      {expanded && <TagPages tag={tag} />}
    </div>
  )
}

/**
 * "Etiketler" in the sidebar: the user's tags with colour and page count.
 * A tag opens in place and lists its pages with the sidebar's own rows; its
 * menu renames, recolours or deletes it. The section can be folded away.
 */
export function TagSection() {
  useTagsSync()
  const tags = useTags((s) => s.tags)
  const loaded = useTags((s) => s.loaded)
  const open = useTags((s) => s.sectionOpen)
  const [dialog, setDialog] = useState<Dialog>(null)

  // A dialog keeps showing the latest name and count of its tag.
  const dialogTag = dialog ? tags.find((t) => t.id === dialog.tag.id) ?? dialog.tag : null

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => useTags.getState().setSectionOpen(!open)}
        className="group/label mt-3 flex min-h-7 w-full cursor-pointer items-center gap-1 rounded-md px-2 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground pointer-coarse:min-h-11"
      >
        <span className="flex-1">Etiketler</span>
        <ChevronRight
          className={cn("h-3.5 w-3.5 transition-transform duration-150", open && "rotate-90")}
          aria-hidden="true"
        />
      </button>

      {open &&
        (tags.length > 0 ? (
          tags.map((tag) => <TagRow key={tag.id} tag={tag} onDialog={setDialog} />)
        ) : loaded ? (
          <p className="px-2 py-1 text-xs leading-relaxed text-muted-foreground">
            Henüz etiketin yok. Bir sayfanın başlığının altındaki “Etiket Ekle” ile
            ekleyebilirsin.
          </p>
        ) : null)}

      {dialog && dialogTag && dialog.kind === "rename" && (
        <RenameTagDialog tag={dialogTag} onClose={() => setDialog(null)} />
      )}
      {dialog && dialogTag && dialog.kind === "color" && (
        <RecolorTagDialog tag={dialogTag} onClose={() => setDialog(null)} />
      )}
      {dialog && dialogTag && dialog.kind === "delete" && (
        <DeleteTagDialog tag={dialogTag} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}
