"use client"

import { useRef, useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import { ChevronsLeft, Plus, Search, Trash2, X } from "lucide-react"
import { Logo } from "@/components/logo"
import { cn } from "@/lib/utils"
import { createPage } from "@/lib/create-page"
import { useSidebar } from "@/stores/use-sidebar"
import { useSearch } from "@/stores/use-search"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useSearchShortcutLabel } from "@/hooks/use-shortcut-label"
import { IconButton } from "@/components/ui/button"
import { DocumentList } from "./document-list"
import { InvitationList } from "./invitation-list"
import { SharedList } from "./shared-list"
import { UserItem } from "./user-item"
import { TrashBox } from "./trash-box"
import { SectionLabel, sidebarRowClass } from "./parts"
// Tags: the user's personal tags.
import { TagSection } from "@/components/tags/tag-section"

interface SidebarProps {
  user: {
    id: string
    name: string
    email: string
    image: string | null
  }
}

const MIN_WIDTH = 200
const MAX_WIDTH = 480

/**
 * Navigation column. On a desktop it sits next to the page and can be
 * resized or closed; on a phone it is a drawer over the page that starts
 * closed and closes again after every navigation.
 */
export function Sidebar({ user }: SidebarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const openSearch = useSearch((s) => s.open)
  const {
    isOpen,
    mobileOpen,
    isResizing,
    setWidth,
    setIsResizing,
    close,
    closeMobile,
    refresh,
  } = useSidebar()
  const isMobile = useMediaQuery("(max-width: 767px)")
  const shortcut = useSearchShortcutLabel()
  const isResizingRef = useRef(false)
  const [showTrash, setShowTrash] = useState(false)

  const visible = isMobile ? mobileOpen : isOpen

  useEffect(() => {
    closeMobile()
  }, [pathname, closeMobile])

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      // A dialog or menu that just closed on this key has handled it.
      if (e.key === "Escape" && !e.defaultPrevented) closeMobile()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [mobileOpen, closeMobile])

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizingRef.current) return
      setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, e.clientX)))
    },
    [setWidth]
  )

  const handleMouseUp = useCallback(() => {
    isResizingRef.current = false
    setIsResizing(false)
    document.removeEventListener("mousemove", handleMouseMove)
    // eslint-disable-next-line react-hooks/immutability -- removes itself; it is assigned before it can run
    document.removeEventListener("mouseup", handleMouseUp)
  }, [setIsResizing, handleMouseMove])

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    isResizingRef.current = true
    setIsResizing(true)
    document.addEventListener("mousemove", handleMouseMove)
    document.addEventListener("mouseup", handleMouseUp)
  }

  const handleCreate = async () => {
    const id = await createPage()
    if (!id) return
    refresh()
    router.push(`/documents/${id}`)
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-40 bg-black/45 md:hidden"
          onClick={closeMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Kenar Çubuğu"
        inert={!visible}
        className={cn(
          "fixed left-0 top-0 z-50 flex h-full w-[320px] max-w-[85vw] flex-col border-r border-border bg-sidebar text-sidebar-foreground md:w-[var(--sidebar-w)] md:max-w-none",
          !isResizing && "transition-transform duration-200 ease-out",
          mobileOpen
            ? "max-md:translate-x-0 max-md:shadow-2xl"
            : "max-md:-translate-x-full",
          isOpen ? "md:translate-x-0" : "md:-translate-x-full"
        )}
      >
        <div className="flex items-center gap-2 px-2 pb-1 pt-2">
          <Link
            href="/documents"
            className="flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-sm font-semibold pointer-coarse:min-h-11"
          >
            <Logo size={20} />
            <span>Kotion</span>
          </Link>
          <IconButton
            label="Menüyü Kapat"
            icon={X}
            onClick={closeMobile}
            className="md:hidden"
          />
          <IconButton
            label="Kenar Çubuğunu Kapat"
            icon={ChevronsLeft}
            onClick={close}
            className="max-md:hidden"
          />
        </div>

        <div className="flex flex-col gap-px px-2">
          <UserItem user={user} />
          <button type="button" onClick={openSearch} className={sidebarRowClass}>
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">Ara</span>
            {shortcut && (
              <kbd className="rounded border border-border px-1.5 py-px font-sans text-[11px] pointer-coarse:hidden">
                {shortcut}
              </kbd>
            )}
          </button>
          <button type="button" onClick={handleCreate} className={sidebarRowClass}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Yeni Sayfa</span>
          </button>
        </div>

        <nav
          aria-label="Sayfalar"
          className="mt-1 min-h-0 flex-1 overflow-y-auto px-2 pb-2"
        >
          <InvitationList />

          <SectionLabel>Favoriler</SectionLabel>
          <DocumentList type="favorites" />

          <SectionLabel>Sayfalar</SectionLabel>
          <DocumentList type="all" />

          <SharedList />

          <TagSection />
        </nav>

        <div className="border-t border-border px-2 py-2">
          <button
            type="button"
            onClick={() => setShowTrash(true)}
            className={sidebarRowClass}
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Çöp Kutusu</span>
          </button>
          <p className="px-2 pt-1 text-xs text-muted-foreground">
            Kotion v{process.env.NEXT_PUBLIC_APP_VERSION}
          </p>
        </div>

        <div
          onMouseDown={handleMouseDown}
          aria-hidden="true"
          className="absolute right-0 top-0 h-full w-[3px] cursor-col-resize bg-transparent transition-colors hover:bg-accent/40 max-md:hidden"
        />
      </aside>

      {showTrash && <TrashBox onClose={() => setShowTrash(false)} />}
    </>
  )
}
