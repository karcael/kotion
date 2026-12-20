"use client"

import Link from "next/link"
import { ChevronRight, MoreHorizontal, Plus, Star, Trash2 } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useSidebar } from "@/stores/use-sidebar"
import { PageIcon } from "@/components/page-icon"
import { IconButton } from "@/components/ui/button"
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu"

interface ItemProps {
  id: string
  label: string
  icon?: string | null
  active?: boolean
  level?: number
  hasChildren?: boolean
  expanded?: boolean
  onExpand?: () => void
  onCreate?: () => void
  isFavorite?: boolean
  /** Shows the page menu and the add sub-page button. */
  actions?: boolean
  /** Small text at the end of the row, such as the owner of a shared page. */
  detail?: string
}

async function errorMessage(res: Response, fallback: string) {
  const body = await res.json().catch(() => null)
  return typeof body?.error === "string" ? body.error : fallback
}

/**
 * One page in the sidebar tree: an expander, a real link to the page and,
 * next to it, the page's actions.
 */
export function Item({
  id,
  label,
  icon,
  active,
  level = 0,
  hasChildren,
  expanded,
  onExpand,
  onCreate,
  isFavorite,
  actions = true,
  detail,
}: ItemProps) {
  const router = useRouter()
  const params = useParams()
  const refresh = useSidebar((s) => s.refresh)
  const [menuOpen, setMenuOpen] = useState(false)

  const handleArchive = async () => {
    const fallback = "Sayfa çöp kutusuna taşınamadı."
    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: true }),
      })
      if (!res.ok) {
        toast.error(await errorMessage(res, fallback))
        return
      }
      refresh()
      // Leave the page only when the trashed page is the one that is open.
      if (params?.documentId === id) router.push("/documents")
    } catch (error) {
      console.error("Failed to archive:", error)
      toast.error(fallback)
    }
  }

  const handleToggleFavorite = async () => {
    const fallback = "Favoriler güncellenemedi."
    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: !isFavorite }),
      })
      if (!res.ok) {
        toast.error(await errorMessage(res, fallback))
        return
      }
      refresh()
    } catch (error) {
      console.error("Failed to toggle favorite:", error)
      toast.error(fallback)
    }
  }

  return (
    <div
      style={{ paddingLeft: `${4 + level * 14}px` }}
      className={cn(
        "group relative flex min-h-[30px] items-center rounded-md pr-1 text-sm transition-colors pointer-coarse:min-h-11",
        active
          ? "bg-foreground/[0.07] font-semibold text-foreground"
          : "text-sidebar-foreground hover:bg-foreground/[0.05]"
      )}
    >
      {hasChildren ? (
        <button
          type="button"
          aria-label={expanded ? "Alt Sayfaları Gizle" : "Alt Sayfaları Göster"}
          aria-expanded={expanded ?? false}
          onClick={onExpand}
          className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground pointer-coarse:h-11 pointer-coarse:w-8"
        >
          <ChevronRight
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-150",
              expanded && "rotate-90"
            )}
            aria-hidden="true"
          />
        </button>
      ) : (
        <span className="w-5 shrink-0 pointer-coarse:w-8" aria-hidden="true" />
      )}

      <Link
        href={`/documents/${id}`}
        draggable={false}
        aria-current={active ? "page" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-md pl-1 -outline-offset-2"
      >
        <PageIcon icon={icon ?? null} size={16} className="shrink-0" />
        <span className="truncate">{label}</span>
      </Link>

      {detail && (
        <span className="ml-2 max-w-[40%] shrink-0 truncate text-xs font-normal text-muted-foreground">
          {detail}
        </span>
      )}

      {actions && (
        <div
          className={cn(
            "ml-1 flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100",
            menuOpen && "opacity-100"
          )}
        >
          <Menu
            label="Sayfa Menüsü"
            onOpenChange={setMenuOpen}
            trigger={(props) => (
              <IconButton
                {...props}
                label="Sayfa Menüsü"
                icon={MoreHorizontal}
                size="xs"
              />
            )}
          >
            <MenuItem
              icon={Star}
              iconClassName={isFavorite ? "fill-yellow-400 text-yellow-400" : undefined}
              onSelect={handleToggleFavorite}
            >
              {isFavorite ? "Favorilerden Kaldır" : "Favorilere Ekle"}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} tone="danger" onSelect={handleArchive}>
              Çöp Kutusuna Taşı
            </MenuItem>
          </Menu>
          <IconButton
            label="Alt Sayfa Ekle"
            icon={Plus}
            size="xs"
            onClick={onCreate}
          />
        </div>
      )}
    </div>
  )
}
