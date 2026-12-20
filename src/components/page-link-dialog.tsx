"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AlertCircle, FileText, Search, SearchX, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { PageIcon } from "./page-icon"
import { Modal } from "@/components/ui/modal"
import { Input } from "@/components/ui/input"
import { displayTitle } from "@/lib/page-title"
import { foldForSearch } from "@/lib/text-fold"
import { cn } from "@/lib/utils"

interface PageItem {
  id: string
  title: string
  icon: string | null
  parentId: string | null
}

interface PageLinkDialogProps {
  onSelect: (page: PageItem) => void
  onClose: () => void
}

function ListMessage({
  icon: Icon,
  children,
}: {
  icon: LucideIcon
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
      <Icon className="h-6 w-6" aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}

export function PageLinkDialog({ onSelect, onClose }: PageLinkDialogProps) {
  const [query, setQuery] = useState("")
  const [pages, setPages] = useState<PageItem[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const optionRefs = useRef<(HTMLLIElement | null)[]>([])

  // Load every page the user can link to, sub-pages included.
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/documents?all=true")
        if (!res.ok) throw new Error(`Pages request failed with status ${res.status}`)
        const data = await res.json()
        setPages(Array.isArray(data) ? data : [])
      } catch (error) {
        console.error("Failed to fetch pages:", error)
        setLoadFailed(true)
        toast.error("Sayfalar yüklenemedi.")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const term = foldForSearch(query.trim())
  const filtered = useMemo(
    () =>
      term
        ? pages.filter((p) => foldForSearch(displayTitle(p.title)).includes(term))
        : pages,
    [pages, term]
  )
  const active = filtered[selectedIndex]

  // Keep the highlighted row visible while moving with the arrow keys.
  useEffect(() => {
    optionRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex, filtered])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (filtered.length === 0) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelectedIndex((p) => (p + 1) % filtered.length)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelectedIndex((p) => (p - 1 + filtered.length) % filtered.length)
    } else if (e.key === "Enter" && active) {
      e.preventDefault()
      onSelect(active)
    }
  }

  // The chain of parent titles above a page, such as "Projeler / Kotion".
  const getParentPath = (page: PageItem): string => {
    if (!page.parentId) return ""
    const parent = pages.find((p) => p.id === page.parentId)
    if (!parent) return ""
    const grandPath = getParentPath(parent)
    const parentTitle = displayTitle(parent.title)
    return grandPath ? `${grandPath} / ${parentTitle}` : parentTitle
  }

  let body: React.ReactNode
  if (loading) {
    body = (
      <div className="flex flex-col gap-1.5 py-1" aria-hidden="true">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-9 animate-pulse rounded-md bg-foreground/5" />
        ))}
      </div>
    )
  } else if (filtered.length === 0) {
    body = loadFailed ? (
      <ListMessage icon={AlertCircle}>Sayfalar yüklenemedi.</ListMessage>
    ) : query.trim() ? (
      <ListMessage icon={SearchX}>Sonuç bulunamadı.</ListMessage>
    ) : (
      <ListMessage icon={FileText}>Henüz sayfa yok.</ListMessage>
    )
  } else {
    body = (
      <ul
        id="page-link-results"
        role="listbox"
        aria-label="Sayfalar"
        className="flex flex-col gap-px"
      >
        {filtered.map((page, index) => {
          const parentPath = getParentPath(page)
          const selected = index === selectedIndex
          return (
            <li
              key={page.id}
              id={`page-link-option-${page.id}`}
              role="option"
              aria-selected={selected}
              ref={(el) => {
                optionRefs.current[index] = el
              }}
              // Keep focus in the search field so typing can go on.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(page)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                selected ? "bg-accent-soft" : "hover:bg-foreground/[0.06]"
              )}
            >
              <PageIcon icon={page.icon} size={16} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <span className="block truncate">{displayTitle(page.title)}</span>
                {parentPath && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {parentPath}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Modal
      id="page-link"
      title="Sayfa Bağlantısı Ekle"
      onClose={onClose}
      flush
      // Anchored near the top so the panel does not jump while filtering.
      placement="top"
    >
      <div className="px-6 pb-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            role="combobox"
            aria-label="Sayfa Ara"
            aria-expanded={filtered.length > 0}
            aria-controls={filtered.length > 0 ? "page-link-results" : undefined}
            aria-autocomplete="list"
            aria-activedescendant={active ? `page-link-option-${active.id}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Sayfa ara..."
            autoComplete="off"
            spellCheck={false}
            data-autofocus=""
            className="pl-8"
          />
        </div>
      </div>

      <div
        className="max-h-64 overflow-y-auto border-t border-border px-3 py-2"
        aria-busy={loading}
      >
        {body}
      </div>
    </Modal>
  )
}
