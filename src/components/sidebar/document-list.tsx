"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Item } from "./item"
import { useSidebar } from "@/stores/use-sidebar"
import { createPage } from "@/lib/create-page"
import { displayTitle } from "@/lib/page-title"

interface Document {
  id: string
  title: string
  icon: string | null
  parentId: string | null
  isFavorite: boolean
  _count: { children: number }
}

interface DocumentListProps {
  type: "all" | "favorites"
  parentId?: string
  level?: number
  /** Whether rows offer the page menu, add sub-page and reordering. */
  actions?: boolean
}

export function DocumentList({
  type,
  parentId,
  level = 0,
  actions = true,
}: DocumentListProps) {
  const params = useParams()
  const router = useRouter()
  const { refreshKey, refresh } = useSidebar()
  const titleOverrides = useSidebar((s) => s.titleOverrides)
  const [documents, setDocuments] = useState<Document[]>([])
  const expanded = useSidebar((s) => s.expanded)
  const setExpanded = useSidebar((s) => s.setExpanded)
  const [loading, setLoading] = useState(true)

  // Drag and drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  useEffect(() => {
    const fetchDocuments = async () => {
      try {
        let url = "/api/documents?"
        // A nested list always shows the children of its page, also under
        // a favourite; only the top-level favourites list asks for favourites.
        if (parentId) {
          url += `parentId=${parentId}`
        } else if (type === "favorites") {
          url += "favorites=true"
        }

        const res = await fetch(url)
        if (res.ok) {
          const data = await res.json()
          setDocuments(data)
        }
      } catch (error) {
        console.error("Failed to fetch documents:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchDocuments()
  }, [parentId, type, refreshKey])

  const toggleExpand = (id: string) => {
    setExpanded(id, !expanded[id])
  }

  const handleCreate = async (docParentId: string) => {
    const id = await createPage(docParentId)
    if (!id) return
    setExpanded(docParentId, true)
    refresh()
    router.push(`/documents/${id}`)
  }

  // Save the new order; on failure go back to the previous one.
  const saveOrder = useCallback(
    async (newDocs: Document[], prevDocs: Document[]) => {
      try {
        const res = await fetch("/api/documents/reorder", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderedIds: newDocs.map((d) => d.id),
          }),
        })
        if (!res.ok) throw new Error("reorder failed")
        refresh()
      } catch (error) {
        console.error("Failed to save order:", error)
        setDocuments(prevDocs)
        toast.error("Sıralama kaydedilemedi.")
      }
    },
    [refresh]
  )

  const handleDragStart = (index: number) => {
    setDragIndex(index)
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (dragIndex === null || dragIndex === index) return
    setDropIndex(index)
  }

  const handleDrop = (index: number) => {
    if (dragIndex === null || dragIndex === index) {
      setDragIndex(null)
      setDropIndex(null)
      return
    }

    const prevDocs = documents
    const newDocs = [...documents]
    const [moved] = newDocs.splice(dragIndex, 1)
    // The indicator is drawn on the target's top edge ("drop before"). Once
    // the dragged row is removed, later indexes shift by one; allow for it.
    const insertAt = dragIndex < index ? index - 1 : index
    newDocs.splice(insertAt, 0, moved)
    setDocuments(newDocs)
    saveOrder(newDocs, prevDocs)
    setDragIndex(null)
    setDropIndex(null)
  }

  const handleDragEnd = () => {
    setDragIndex(null)
    setDropIndex(null)
  }

  if (loading && level === 0) {
    return (
      <div aria-hidden="true">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="my-1 h-7 animate-pulse rounded-md bg-foreground/5" />
        ))}
      </div>
    )
  }

  if (documents.length === 0 && level === 0) {
    return (
      <p className="px-2 py-1 text-[13px] text-muted-foreground">
        {type === "favorites" ? "Henüz favori sayfan yok." : "Henüz sayfa yok."}
      </p>
    )
  }

  const sortable = actions && type === "all"

  return (
    <div>
      {documents.map((doc, index) => (
        <div
          key={doc.id}
          draggable={sortable}
          onDragStart={sortable ? () => handleDragStart(index) : undefined}
          onDragOver={sortable ? (e) => handleDragOver(e, index) : undefined}
          onDrop={sortable ? () => handleDrop(index) : undefined}
          onDragEnd={sortable ? handleDragEnd : undefined}
          className={`${dragIndex === index ? "opacity-40" : ""} ${
            dropIndex === index && dragIndex !== null
              ? "border-t-2 border-accent"
              : ""
          }`}
        >
          <Item
            id={doc.id}
            label={displayTitle(titleOverrides[doc.id] ?? doc.title)}
            icon={doc.icon}
            active={params?.documentId === doc.id}
            level={level}
            hasChildren={doc._count.children > 0}
            expanded={expanded[doc.id]}
            onExpand={() => toggleExpand(doc.id)}
            onCreate={() => handleCreate(doc.id)}
            isFavorite={doc.isFavorite}
            actions={actions}
          />
          {expanded[doc.id] && (
            <DocumentList
              type={type}
              parentId={doc.id}
              level={level + 1}
              actions={actions}
            />
          )}
        </div>
      ))}
    </div>
  )
}
