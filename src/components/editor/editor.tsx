"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { reportUnauthorized } from "@/lib/session-check"
import { useEditor, EditorContent } from "@tiptap/react"
import { getEditorExtensions } from "./extensions"
import { BubbleMenuBar } from "./bubble-menu-bar"
import { TableMenu } from "./table-menu"
import { ColumnsMenu } from "./columns-menu"
import { DragHandleReact } from "./drag-handle-react"
import { TableRowResize } from "./table-row-resize"
import { ColumnResize } from "./column-resize"
import { ImageUploadDialog } from "@/components/image-upload-dialog"
import { PageLinkDialog } from "@/components/page-link-dialog"
import { TextSelection } from "@tiptap/pm/state"
import { backgroundFetch } from "@/lib/background-fetch"

interface EditorProps {
  documentId?: string
  initialContent?: unknown
  onChange?: (content: unknown) => void
  // Uzak (polling) bir güncelleme uygulandığında çağrılır. Yerel değişiklik
  // değildir, bu yüzden kaydetmeyi tetiklemez; yalnızca üst bileşenin en güncel
  // içeriği (Ctrl+S ve kurtarma için) bilmesini sağlar.
  /** Remote content was applied to the editor. */
  onRemoteUpdate?: (
    content: unknown,
    meta: { contentVersion: number; updatedAt: string }
  ) => void
  /** The page was trashed or restored elsewhere, or the role changed. */
  onRemoteState?: (state: { isArchived: boolean; role: string }) => void
  /** The page no longer exists or access was removed. */
  onRemoteGone?: () => void
  /** Content version the page currently holds (own saves included). */
  getKnownVersion: () => number
  /** True while local content has not reached the server yet. */
  hasPendingSave: () => boolean
  editable?: boolean
}

export function Editor({
  documentId,
  initialContent,
  onChange,
  onRemoteUpdate,
  onRemoteState,
  onRemoteGone,
  getKnownVersion,
  hasPendingSave,
  editable = true,
}: EditorProps) {
  const router = useRouter()
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onRemoteUpdateRef = useRef(onRemoteUpdate)
  onRemoteUpdateRef.current = onRemoteUpdate
  const onRemoteStateRef = useRef(onRemoteState)
  onRemoteStateRef.current = onRemoteState
  const onRemoteGoneRef = useRef(onRemoteGone)
  onRemoteGoneRef.current = onRemoteGone
  const getKnownVersionRef = useRef(getKnownVersion)
  getKnownVersionRef.current = getKnownVersion
  const hasPendingSaveRef = useRef(hasPendingSave)
  hasPendingSaveRef.current = hasPendingSave

  // Poll state:
  // - lastLocalEditRef: time of the last local edit (the poll waits for a pause).
  // - unusableVersionRef: a remote version that could not be applied, so the
  //   same broken content is not fetched again on every tick.
  const lastLocalEditRef = useRef(0)
  const unusableVersionRef = useRef<number | null>(null)
  const dialogOpenRef = useRef(false)
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [bubbleMenuPos, setBubbleMenuPos] = useState<{
    top: number
    left: number
  } | null>(null)

  const [tableMenuPos, setTableMenuPos] = useState<{
    top: number
    left: number
  } | null>(null)

  const [isInTable, setIsInTable] = useState(false)
  const [isInColumns, setIsInColumns] = useState(false)
  const [columnsMenuPos, setColumnsMenuPos] = useState<{
    top: number
    left: number
  } | null>(null)
  const [showImageDialog, setShowImageDialog] = useState(false)
  const [showPageLinkDialog, setShowPageLinkDialog] = useState(false)
  const pendingImageRangeRef = useRef<{ from: number; to: number } | null>(
    null
  )
  const pendingPageLinkRangeRef = useRef<{ from: number; to: number } | null>(
    null
  )
  const editorContainerRef = useRef<HTMLDivElement>(null)

  const editor = useEditor({
    immediatelyRender: false,
    extensions: getEditorExtensions({
      onImageRequest: (range: { from: number; to: number }) => {
        pendingImageRangeRef.current = range
        setShowImageDialog(true)
      },
      onPageLinkRequest: (range: { from: number; to: number }) => {
        pendingPageLinkRangeRef.current = range
        setShowPageLinkDialog(true)
      },
    }),
    content: initialContent as Record<string, unknown> | undefined,
    editable,
    editorProps: {
      attributes: {
        class: "focus:outline-none max-w-full",
      },
    },
    onUpdate: ({ editor }) => {
      lastLocalEditRef.current = Date.now()
      onChangeRef.current?.(editor.getJSON())
    },
    onSelectionUpdate: ({ editor }) => {
      try {
        const { from, to } = editor.state.selection

        const inTable = editor.isActive("table")
        setIsInTable(inTable)

        if (inTable) {
          try {
            const { view } = editor
            const domAtPos = view.domAtPos(from)
            const tableEl =
              (domAtPos.node as HTMLElement)?.closest?.("table") ||
              (domAtPos.node.parentElement as HTMLElement)?.closest?.("table")

            if (tableEl) {
              const rect = tableEl.getBoundingClientRect()
              setTableMenuPos({
                top: rect.top - 44,
                left: rect.left + rect.width / 2,
              })
            }
          } catch {
            // Position may be invalid during table resize
          }

          if (from === to) {
            setBubbleMenuPos(null)
          }
        } else {
          setTableMenuPos(null)
        }

        const { $from } = editor.state.selection
        let inColumns = false
        for (let depth = $from.depth; depth > 0; depth--) {
          if ($from.node(depth).type.name === "columns") {
            inColumns = true
            try {
              const { view } = editor
              const domAtPos = view.domAtPos(from)
              const columnsEl =
                (domAtPos.node as HTMLElement)?.closest?.(".columns-layout") ||
                (domAtPos.node.parentElement as HTMLElement)?.closest?.(
                  ".columns-layout"
                )

              if (columnsEl) {
                const rect = columnsEl.getBoundingClientRect()
                setColumnsMenuPos({
                  top: rect.top - 44,
                  left: rect.left + rect.width / 2,
                })
              }
            } catch {
              // Position may be invalid during resize
            }
            break
          }
        }
        setIsInColumns(inColumns)
        if (!inColumns) setColumnsMenuPos(null)

        if (from === to) {
          setBubbleMenuPos(null)
          return
        }

        const { view } = editor
        const start = view.coordsAtPos(from)
        const end = view.coordsAtPos(to)

        setBubbleMenuPos({
          top: start.top - 50,
          left: (start.left + end.left) / 2,
        })
      } catch {
        // Ignore position errors during concurrent operations
      }
    },
    onBlur: () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current)
      blurTimeoutRef.current = setTimeout(() => {
        setBubbleMenuPos(null)
      }, 200)
    },
  })

  useEffect(() => {
    if (editor) {
      // Second argument false: switching editability is not a content change
      // and must not emit an update (which would save the page on every open).
      editor.setEditable(editable, false)
    }
  }, [editor, editable])

  // Açılışta bekleyen blur zamanlayıcısını temizle.
  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current)
    }
  }, [])

  // Görsel/sayfa bağlantısı dialog'u açıkken polling uzak içeriği uygulamamalı;
  // aksi halde kaydedilmiş ekleme aralığı (range) kayar.
  useEffect(() => {
    dialogOpenRef.current = showImageDialog || showPageLinkDialog
  }, [showImageDialog, showPageLinkDialog])


  // === Polling: look for changes made elsewhere every 3 seconds ===
  // The poll asks for the page's content version only. The full page is
  // fetched when that version differs from the one this tab holds, and it is
  // applied only while the user is not typing and nothing waits to be saved
  // (an unsaved local change is settled by the versioned save instead).
  useEffect(() => {
    if (!documentId || !editor) return

    const POLL_MS = 3000
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const canApplyRemote = () =>
      Date.now() - lastLocalEditRef.current >= POLL_MS &&
      !editor.view.composing && // do not break an IME composition
      !dialogOpenRef.current && // an open dialog holds a document range
      !hasPendingSaveRef.current()

    const pollOnce = async () => {
      const res = await backgroundFetch(`/api/documents/${documentId}/version`)
      if (res.status === 401) {
        reportUnauthorized()
        return
      }
      if (res.status === 403 || res.status === 404) {
        onRemoteGoneRef.current?.()
        return
      }
      if (!res.ok) return

      const state = await res.json()
      onRemoteStateRef.current?.({
        isArchived: state.isArchived,
        role: state.role,
      })

      const remoteVersion: number = state.contentVersion
      if (
        remoteVersion === getKnownVersionRef.current() ||
        remoteVersion === unusableVersionRef.current ||
        !canApplyRemote()
      ) {
        return
      }

      const full = await backgroundFetch(`/api/documents/${documentId}`)
      if (!full.ok) return
      const data = await full.json()

      // The user may have typed or opened a dialog while the page loaded.
      if (stopped || !data.content || !canApplyRemote()) return
      if (data.contentVersion === getKnownVersionRef.current()) return

      // Apply without adding to the undo history or triggering a local save.
      if (applyRemoteContent(data.content)) {
        onRemoteUpdateRef.current?.(data.content, {
          contentVersion: data.contentVersion,
          updatedAt: data.updatedAt,
        })
      } else {
        unusableVersionRef.current = data.contentVersion
      }
    }

    // One request at a time: the next tick is scheduled when this one ends.
    const tick = async () => {
      timer = null
      if (stopped) return
      try {
        if (document.visibilityState === "visible") await pollOnce()
      } catch {
        // Network error: try again on the next tick.
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS)
    }

    // A hidden tab does not poll; catch up as soon as it is visible again.
    const onVisibility = () => {
      if (document.visibilityState !== "visible" || stopped) return
      if (timer) clearTimeout(timer)
      void tick()
    }

    timer = setTimeout(tick, POLL_MS)
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
    // applyRemoteContent is stable for the lifetime of the editor instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, editor])

  // Uzak içeriği editöre uygular: geçmişe eklemez, onUpdate tetiklemez ve
  // imleç pozisyonunu güvenli sınırlar içinde korur. Başarılıysa true döner;
  // geçersiz içerik/pozisyon hatasında editöre dokunmadan false döner.
  const applyRemoteContent = useCallback(
    (content: unknown): boolean => {
      if (!editor) return false
      const { state, view } = editor
      try {
        const node = state.schema.nodeFromJSON(
          content as Record<string, unknown>
        )
        const { from, to } = state.selection
        const tr = state.tr.replaceWith(0, state.doc.content.size, node.content)
        tr.setMeta("addToHistory", false)
        tr.setMeta("preventUpdate", true)

        const newSize = tr.doc.content.size
        const safeFrom = Math.min(from, newSize)
        const safeTo = Math.min(to, newSize)
        try {
          tr.setSelection(TextSelection.create(tr.doc, safeFrom, safeTo))
        } catch {
          // İmleç geri yüklenemezse sorun değil.
        }

        view.dispatch(tr)
        return true
      } catch {
        // Geçersiz içerik veya pozisyon: editöre dokunma.
        return false
      }
    },
    [editor]
  )

  const handleImageSelected = (url: string) => {
    if (!editor) return

    const range = pendingImageRangeRef.current
    if (range) {
      editor.chain().focus().deleteRange(range).setImage({ src: url }).run()
      pendingImageRangeRef.current = null
    } else {
      editor.chain().focus().setImage({ src: url }).run()
    }
    setShowImageDialog(false)
  }

  const handlePageLinkSelected = (page: { id: string; title: string; icon: string | null }) => {
    if (!editor) return

    const range = pendingPageLinkRangeRef.current
    if (range) {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: "pageLink",
          attrs: { pageId: page.id, title: page.title, icon: page.icon },
        })
        .run()
      pendingPageLinkRangeRef.current = null
    } else {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "pageLink",
          attrs: { pageId: page.id, title: page.title, icon: page.icon },
        })
        .run()
    }
    setShowPageLinkDialog(false)
  }

  // Bağlantı tıklamalarını yönet. Sayfa bağlantısında normal sol tık aynı
  // sekmede SPA geçişi yapar; orta tık (tekerlek) ve Ctrl/Cmd/Shift+tık ise
  // tarayıcının varsayılan "yeni sekme" davranışına bırakılır. Harici bağlantılar
  // yeni sekmede açılır.
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement

      const pageLink = target.closest("[data-page-navigate]")
      if (pageLink) {
        const pageId = pageLink.getAttribute("data-page-navigate")
        if (!pageId) return
        // Modifier'lı tık: tarayıcının yeni-sekme davranışını koru.
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        e.stopPropagation()
        router.push(`/documents/${pageId}`)
        return
      }

      // Harici bağlantı (link mark): yeni sekmede aç.
      const anchor = target.closest("a[href]") as HTMLAnchorElement | null
      if (anchor) {
        const href = anchor.getAttribute("href") || ""
        if (/^https?:\/\//i.test(href)) {
          e.preventDefault()
          window.open(href, "_blank", "noopener,noreferrer")
        }
      }
    }

    // Orta tık (tekerlek) "click" tetiklemez; sayfa bağlantısının <a href>'i
    // sayesinde tarayıcı onu doğrudan yeni sekmede açar.
    const container = editorContainerRef.current
    if (!container) return
    container.addEventListener("click", handleClick)
    return () => container.removeEventListener("click", handleClick)
  }, [router, editor]) // editor hazır olduğunda ref de dolu olur

  if (!editor) return null

  return (
    <div className="relative" ref={editorContainerRef}>
      {bubbleMenuPos && editable && (
        <div
          className="fixed z-50"
          style={{
            top: `${bubbleMenuPos.top}px`,
            left: `${bubbleMenuPos.left}px`,
            transform: "translateX(-50%)",
          }}
        >
          <BubbleMenuBar editor={editor} />
        </div>
      )}

      {isInTable && tableMenuPos && editable && (
        <div
          className="fixed z-50"
          style={{
            top: `${tableMenuPos.top}px`,
            left: `${tableMenuPos.left}px`,
            transform: "translateX(-50%)",
          }}
        >
          <TableMenu editor={editor} />
        </div>
      )}

      {isInColumns && columnsMenuPos && editable && !isInTable && (
        <div
          className="fixed z-50"
          style={{
            top: `${columnsMenuPos.top}px`,
            left: `${columnsMenuPos.left}px`,
            transform: "translateX(-50%)",
          }}
        >
          <ColumnsMenu editor={editor} />
        </div>
      )}

      <DragHandleReact editor={editor} containerRef={editorContainerRef} />
      <TableRowResize editor={editor} />
      <ColumnResize editor={editor} />

      <EditorContent editor={editor} />

      {showImageDialog && (
        <ImageUploadDialog
          title="Görsel Ekle"
          onSelect={handleImageSelected}
          onClose={() => {
            setShowImageDialog(false)
            pendingImageRangeRef.current = null
          }}
        />
      )}

      {showPageLinkDialog && (
        <PageLinkDialog
          onSelect={handlePageLinkSelected}
          onClose={() => {
            setShowPageLinkDialog(false)
            pendingPageLinkRangeRef.current = null
          }}
        />
      )}
    </div>
  )
}
