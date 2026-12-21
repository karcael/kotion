"use client"

import { useEffect, useRef } from "react"
import { EditorContent, useEditor } from "@tiptap/react"
import { getEditorExtensions } from "@/components/editor/extensions"
import { Cover } from "@/components/cover"
import { PageIcon } from "@/components/page-icon"
import { displayTitle } from "@/lib/page-title"
import type { PublicDocument } from "@/lib/public-link"

interface PublicDocumentViewProps {
  token: string
  /** Built on the server by buildPublicDocument; nothing else is sent. */
  document: PublicDocument
}

/**
 * The reading view of a public page: cover, icon, title and the content in
 * the app's editor, read-only. Unlike the app's Editor component it has no
 * polling, no menus and no session calls; the attachment block downloads
 * through the public route because the editor is told the token.
 */
export function PublicDocumentView({ token, document }: PublicDocumentViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: getEditorExtensions({ publicToken: token }),
    content: (document.content ?? undefined) as Record<string, unknown> | undefined,
    editorProps: { attributes: { class: "focus:outline-none max-w-full" } },
  })

  // Outside links open in a new tab without a referrer. Other links (file
  // downloads under this page's address) keep their own behaviour.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement).closest("a[href]") as HTMLAnchorElement | null
      if (!anchor) return
      const href = anchor.getAttribute("href") ?? ""
      if (!/^https?:\/\//i.test(href)) return
      event.preventDefault()
      window.open(href, "_blank", "noopener,noreferrer")
    }
    container.addEventListener("click", onClick)
    return () => container.removeEventListener("click", onClick)
  }, [editor])

  return (
    <div className="public-page flex min-h-dvh flex-col">
      {document.coverImage && <Cover url={document.coverImage} />}

      <main className="mx-auto w-full max-w-4xl flex-1 pb-24 md:px-8 lg:px-12">
        {/* Same gutters as the app's page, so icon, title and text share one edge. */}
        <div className="px-5 md:px-[54px]">
          <div className="pb-4 pt-8">
            {document.icon && (
              <div className="mb-3">
                <PageIcon icon={document.icon} size={56} />
              </div>
            )}
            <h1 className="break-words text-4xl font-bold">{displayTitle(document.title)}</h1>
          </div>
        </div>
        <div className="relative" ref={containerRef}>
          <EditorContent editor={editor} />
        </div>
      </main>

      <footer className="px-5 pb-8 text-center text-xs text-muted-foreground">
        Kotion ile yayımlandı.
      </footer>
    </div>
  )
}
