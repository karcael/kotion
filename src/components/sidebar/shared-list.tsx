"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { useSidebar } from "@/stores/use-sidebar"
import { displayTitle } from "@/lib/page-title"
import { Item } from "./item"
import { DocumentList } from "./document-list"
import { SectionLabel } from "./parts"

interface SharedDocument {
  id: string
  title: string
  icon: string | null
  role: string
  ownerName: string
  _count?: { children: number }
}

/**
 * Pages other people shared with the user. The rows are for navigation only:
 * a shared page can be opened and expanded here, its actions live on the page.
 */
export function SharedList() {
  const params = useParams()
  const refreshKey = useSidebar((s) => s.refreshKey)
  const expanded = useSidebar((s) => s.expanded)
  const setExpanded = useSidebar((s) => s.setExpanded)
  const [documents, setDocuments] = useState<SharedDocument[]>([])

  useEffect(() => {
    fetch("/api/documents?shared=true")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setDocuments(data)
      })
      .catch((error) => {
        console.error("Failed to fetch shared pages:", error)
      })
  }, [refreshKey])

  if (documents.length === 0) return null

  return (
    <div>
      <SectionLabel>Paylaşılanlar</SectionLabel>
      {documents.map((doc) => (
        <div key={doc.id}>
          <Item
            id={doc.id}
            label={displayTitle(doc.title)}
            icon={doc.icon}
            active={params?.documentId === doc.id}
            hasChildren={(doc._count?.children ?? 0) > 0}
            expanded={expanded[doc.id]}
            onExpand={() => setExpanded(doc.id, !expanded[doc.id])}
            actions={false}
            detail={doc.ownerName}
          />
          {expanded[doc.id] && (
            <DocumentList type="all" parentId={doc.id} level={1} actions={false} />
          )}
        </div>
      ))}
    </div>
  )
}
