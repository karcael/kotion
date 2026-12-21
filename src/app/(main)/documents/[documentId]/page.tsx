"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { FileQuestion, WifiOff } from "lucide-react"
import { toast } from "sonner"
import { Toolbar } from "@/components/toolbar"
import { Cover } from "@/components/cover"
import { Banner } from "@/components/banner"
import { TopBarSlot } from "@/components/top-bar"
import { Outline } from "@/components/editor/outline"
import type { Editor as TiptapEditor } from "@tiptap/react"
import { DocumentActions } from "@/components/document-actions"
import { Breadcrumb } from "@/components/breadcrumb"
import { Editor } from "@/components/editor/editor"
import { Spinner } from "@/components/spinner"
import { RecoveryDialog } from "@/components/recovery-dialog"
import { StatusScreen, statusActionClass } from "@/components/status-screen"
import { useCurrentUser } from "@/components/providers/current-user"
import { useSidebar } from "@/stores/use-sidebar"
import { useSession } from "@/stores/use-session"
import {
  clearRecovery,
  decideRecovery,
  readRecovery,
  writeRecovery,
  type RecoveryRecord,
} from "@/lib/recovery"
import {
  createSaveQueue,
  type SaveQueue,
  type SaveResult,
  type SaveStatus,
} from "@/lib/save-queue"
import { registerSaveFlusher } from "@/lib/pending-saves"
import { reportUnauthorized } from "@/lib/session-check"
import { timeoutSignal } from "@/lib/abort"
import { stableStringify } from "@/lib/utils"
import { displayTitle } from "@/lib/page-title"
// Tags: the user's own tags under the title.
import { PageTags } from "@/components/tags/page-tags"

interface Crumb {
  id: string
  title: string
  icon: string | null
}

interface Document {
  id: string
  title: string
  content: unknown
  /** Incremented by the server on every content write. */
  contentVersion: number
  icon: string | null
  coverImage: string | null
  isArchived: boolean
  isFavorite: boolean
  updatedAt: string
  role?: string
  canManageSharing?: boolean
  ancestors?: Crumb[]
  showOutline?: boolean
}

type LoadState = "loading" | "ready" | "not-found" | "error"

const SAVE_DEBOUNCE_MS = 1000
const SAVE_RETRY_DELAYS_MS = [2000, 5000, 15000, 30000]
const RECOVERY_SAVE_TIMEOUT_MS = 10000
// How often a load that got 401 is retried when the session turns out valid.
const MAX_UNAUTHORIZED_RETRIES = 2
// Browsers refuse keepalive requests with a body above roughly 64 KB.
const KEEPALIVE_BODY_LIMIT = 60_000

export default function DocumentPage() {
  const params = useParams()
  const user = useCurrentUser()
  const refreshRef = useRef(useSidebar.getState().refresh)
  // eslint-disable-next-line react-hooks/refs -- latest-value ref, read by callbacks outside render
  refreshRef.current = useSidebar.getState().refresh
  const sessionExpired = useSession((s) => s.sessionExpired)
  const [document, setDocument] = useState<Document | null>(null)
  const [loadState, setLoadState] = useState<LoadState>("loading")
  // Bumped to load the document again (retry button, sign-in after a 401).
  const [loadAttempt, setLoadAttempt] = useState(0)
  // A local copy the user has to decide about, and why it is being offered.
  const [pendingRecovery, setPendingRecovery] = useState<RecoveryRecord | null>(
    null
  )
  const [recoveryReason, setRecoveryReason] = useState<"copy" | "conflict">(
    "copy"
  )
  // Bumped to remount the editor with replaced content.
  const [editorKey, setEditorKey] = useState(0)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved")
  const queueRef = useRef<SaveQueue<unknown> | null>(null)
  // Content as the editor shows it; null until the first local or remote change.
  const latestContentRef = useRef<unknown>(null)
  // Server state this tab's content is based on.
  const contentVersionRef = useRef(0)
  const baseUpdatedAtRef = useRef<string | null>(null)
  const wasExpiredRef = useRef(false)
  // `savedAt` of the recovery copy this tab wrote. Copies written by another
  // tab, or postponed by the user, must not be replaced or removed from here.
  const ownRecoverySavedAtRef = useRef<string | null>(null)
  const unauthorizedRetriesRef = useRef(0)
  const documentId = params?.documentId as string

  // Sends content to the server outside the save queue and without a version
  // check (explicit recovery). Returns the saved state, or null on failure.
  const saveContent = useCallback(
    async (
      content: unknown,
      signal?: AbortSignal
    ): Promise<{ updatedAt: string; contentVersion: number } | null> => {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        signal,
      })
      if (!res.ok) return null
      const saved = await res.json()
      if (
        typeof saved?.updatedAt !== "string" ||
        typeof saved?.contentVersion !== "number"
      ) {
        return null
      }
      return { updatedAt: saved.updatedAt, contentVersion: saved.contentVersion }
    },
    [documentId]
  )

  useEffect(() => {
    if (!documentId) return

    const controller = new AbortController()

    const load = async () => {
      setLoadState("loading")
      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          signal: controller.signal,
        })

        if (res.status === 401) {
          const outcome = await reportUnauthorized()
          if (controller.signal.aborted) return
          if (outcome === "expired") {
            // Stay in the loading state; the load is retried after sign-in.
            return
          }
          // The session is fine after all (the 401 belonged to a request sent
          // around a sign-in), or its state could not be determined.
          if (
            outcome === "valid" &&
            unauthorizedRetriesRef.current < MAX_UNAUTHORIZED_RETRIES
          ) {
            unauthorizedRetriesRef.current += 1
            setLoadAttempt((n) => n + 1)
            return
          }
          setLoadState("error")
          return
        }
        unauthorizedRetriesRef.current = 0
        if (res.status === 403 || res.status === 404) {
          setLoadState("not-found")
          return
        }
        if (!res.ok) {
          setLoadState("error")
          return
        }

        const data: Document = await res.json()
        const canEdit = !data.isArchived && data.role !== "VIEWER"
        let record = canEdit ? readRecovery(documentId) : null

        // A copy written while the tab was closing is usually saved by the
        // same closing tab. If the server already holds exactly that content
        // there is nothing to recover.
        if (
          record &&
          stableStringify(record.content) === stableStringify(data.content)
        ) {
          clearRecovery(documentId)
          record = null
        }

        if (record) {
          const decision = decideRecovery(record, {
            userId: user.id,
            serverUpdatedAt: data.updatedAt,
          })

          if (decision === "discard") {
            clearRecovery(documentId)
          } else if (decision === "apply") {
            // The server still holds the version the copy was based on, so
            // nothing newer can be lost. Save first, then open the editor with
            // the copy; it is only dropped once the save is confirmed.
            try {
              const saved = await saveContent(
                record.content,
                timeoutSignal(RECOVERY_SAVE_TIMEOUT_MS, controller.signal)
              )
              if (saved) {
                data.content = record.content
                data.updatedAt = saved.updatedAt
                data.contentVersion = saved.contentVersion
                clearRecovery(documentId)
                toast.success("Kaydedilmemiş değişikliklerin geri yüklendi.")
              }
            } catch {
              // Save failed or timed out: keep the copy for the next attempt.
            }
          } else {
            setRecoveryReason("copy")
            setPendingRecovery(record)
          }
        }

        if (controller.signal.aborted) return
        baseUpdatedAtRef.current = data.updatedAt
        contentVersionRef.current = data.contentVersion
        setDocument(data)
        setLoadState("ready")
      } catch {
        if (controller.signal.aborted) return
        setLoadState("error")
      }
    }

    load()
    return () => controller.abort()
  }, [documentId, loadAttempt, user.id, saveContent])

  // Keep the browser tab title in sync with the page title.
  useEffect(() => {
    if (document) {
      window.document.title = `${displayTitle(document.title)} - Kotion`
    }
    return () => {
      window.document.title = "Kotion"
    }
    // Runs only when the title changes, not on every other document update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.title])

  // Removes the recovery copy, but only if this tab wrote it.
  const clearOwnRecovery = useCallback(() => {
    const own = ownRecoverySavedAtRef.current
    if (!own) return
    ownRecoverySavedAtRef.current = null
    if (readRecovery(documentId)?.savedAt === own) clearRecovery(documentId)
  }, [documentId])

  // Writes this tab's unsaved content as a recovery copy. A copy this tab did
  // not write (another tab's, or one the user chose to decide about later) is
  // left alone: it exists nowhere else, while this tab's content is on screen.
  const writeOwnRecovery = useCallback(
    (content: unknown) => {
      const existing = readRecovery(documentId)
      if (existing && existing.savedAt !== ownRecoverySavedAtRef.current) return
      const savedAt = new Date().toISOString()
      writeRecovery(documentId, {
        content,
        userId: user.id,
        savedAt,
        baseUpdatedAt: baseUpdatedAtRef.current,
      })
      ownRecoverySavedAtRef.current = savedAt
    },
    [documentId, user.id]
  )

  // Title, icon, cover and flags. Content goes through the save queue.
  const updateDocument = useCallback(
    async (updates: Partial<Document>): Promise<boolean> => {
      if (!documentId) return false

      const needsRefresh =
        "title" in updates ||
        "icon" in updates ||
        "isArchived" in updates ||
        "isFavorite" in updates

      setDocument((prev) => (prev ? { ...prev, ...updates } : null))

      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        })
        if (res.status === 401) {
          reportUnauthorized()
          return false
        }
        if (!res.ok) {
          toast.error("Değişiklikler kaydedilemedi.", {
            id: "document-save-error",
          })
          return false
        }

        const saved = await res.json().catch(() => null)
        if (typeof saved?.updatedAt === "string") {
          baseUpdatedAtRef.current = saved.updatedAt
        }

        if (needsRefresh) {
          refreshRef.current()
          if ("title" in updates) {
            useSidebar.getState().clearTitleOverride(documentId)
          }
        }
        return true
      } catch (error) {
        console.error("Failed to update document:", error)
        toast.error("Değişiklikler kaydedilemedi.", {
          id: "document-save-error",
        })
        return false
      }
    },
    [documentId]
  )

  // One content save, as the queue sees it. The write only succeeds if the
  // server still holds the version this tab's content is based on.
  const saveQueued = useCallback(
    async (content: unknown): Promise<SaveResult> => {
      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content,
            baseVersion: contentVersionRef.current,
          }),
        })
        if (res.status === 401) {
          reportUnauthorized()
          return { ok: false, reason: "unauthorized" }
        }
        if (res.status === 409) return { ok: false, reason: "conflict" }
        if (!res.ok) return { ok: false, reason: "error" }

        const saved = await res.json().catch(() => null)
        if (typeof saved?.contentVersion === "number") {
          contentVersionRef.current = saved.contentVersion
        }
        if (typeof saved?.updatedAt === "string") {
          baseUpdatedAtRef.current = saved.updatedAt
        }
        clearOwnRecovery()
        return { ok: true }
      } catch {
        return { ok: false, reason: "error" }
      }
    },
    [documentId, clearOwnRecovery]
  )

  // A save was refused because the page changed elsewhere. Show the current
  // server version, keep what was typed here as a recovery copy and let the
  // user choose between the two.
  const handleConflict = useCallback(
    async (content: unknown) => {
      try {
        const res = await fetch(`/api/documents/${documentId}`)
        if (!res.ok) throw new Error(`Unexpected status ${res.status}`)
        const server: Document = await res.json()

        const record: RecoveryRecord = {
          content,
          userId: user.id,
          savedAt: new Date().toISOString(),
          baseUpdatedAt: baseUpdatedAtRef.current,
        }
        writeRecovery(documentId, record)
        ownRecoverySavedAtRef.current = null

        baseUpdatedAtRef.current = server.updatedAt
        contentVersionRef.current = server.contentVersion
        latestContentRef.current = null
        queueRef.current?.reset()
        setDocument(server)
        setEditorKey((k) => k + 1)
        setRecoveryReason("conflict")
        setPendingRecovery(record)
      } catch (error) {
        console.error("Failed to load the current version:", error)
        // Nothing is lost: the typed content stays in the editor and in the
        // queue, which stays blocked until the page is reloaded.
        writeOwnRecovery(content)
        toast.error(
          "Sayfa başka bir yerde değişti ve güncel hali alınamadı. Yazdıkların bu tarayıcıda yedeklendi; sayfayı yenile.",
          { id: "document-conflict", duration: Infinity }
        )
      }
    },
    [documentId, user.id, writeOwnRecovery]
  )

  // The queue lives as long as this page instance. Its callbacks go through
  // refs so that re-created functions never replace the queue (and with it
  // the content waiting inside).
  /* eslint-disable react-hooks/refs -- latest-value refs, read by the queue outside render */
  const saveQueuedRef = useRef(saveQueued)
  saveQueuedRef.current = saveQueued
  const handleConflictRef = useRef(handleConflict)
  handleConflictRef.current = handleConflict
  /* eslint-enable react-hooks/refs */

  useEffect(() => {
    const queue = createSaveQueue<unknown>({
      debounceMs: SAVE_DEBOUNCE_MS,
      retryDelaysMs: SAVE_RETRY_DELAYS_MS,
      save: (content) => saveQueuedRef.current(content),
      onStatus: setSaveStatus,
      onConflict: (content) => void handleConflictRef.current(content),
    })
    queueRef.current = queue

    // Lets the app wait for this page's save before it signs the user out.
    const unregister = registerSaveFlusher(() => queue.flush())

    return () => {
      unregister()
      // Leaving the page (SPA navigation): send what is still pending. A
      // normal request completes after the navigation, so no keepalive (and
      // no body-size limit) is needed. The queue is disposed afterwards.
      void queue.flush().finally(() => queue.dispose())
    }
  }, [])

  const handleContentChange = useCallback((content: unknown) => {
    latestContentRef.current = content
    queueRef.current?.change(content)
  }, [])

  // Ctrl+S / Cmd+S: save immediately, bypass the debounce.
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault()
        const queue = queueRef.current
        if (!queue) return
        await queue.flush()
        if (!queue.hasPending()) toast.success("Kaydedildi.")
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // The tab is closing or going away with unsaved content. A local copy is
  // written first (synchronous, no size limit), then the save is attempted
  // with keepalive so it can outlive the page. If that request does not make
  // it, the copy is offered the next time the page is opened.
  useEffect(() => {
    const handlePageHide = () => {
      const content = queueRef.current?.getPending()
      if (content == null) return

      writeOwnRecovery(content)

      const body = JSON.stringify({
        content,
        baseVersion: contentVersionRef.current,
      })
      if (body.length <= KEEPALIVE_BODY_LIMIT) {
        fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {})
      }
    }
    // pagehide also fires where beforeunload does not (mobile Safari).
    window.addEventListener("beforeunload", handlePageHide)
    window.addEventListener("pagehide", handlePageHide)
    return () => {
      window.removeEventListener("beforeunload", handlePageHide)
      window.removeEventListener("pagehide", handlePageHide)
    }
  }, [documentId, writeOwnRecovery])

  // Session lost and regained while this page is open.
  useEffect(() => {
    if (!documentId) return

    if (sessionExpired) {
      wasExpiredRef.current = true
      // Keep a local copy of unsaved work in case the user does not sign in
      // again from this tab. Nothing is written when everything is saved.
      const content = queueRef.current?.getPending()
      if (content != null) writeOwnRecovery(content)
      return
    }

    if (!wasExpiredRef.current) return
    wasExpiredRef.current = false

    // Signed in again in place.
    if (loadState === "loading") {
      // The page never finished loading because of the 401: load it now.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to the session coming back
      setLoadAttempt((n) => n + 1)
      return
    }
    // Send what was waiting. If the page changed elsewhere meanwhile, the
    // versioned save is refused and the conflict flow takes over.
    queueRef.current?.resume()
  }, [sessionExpired, documentId, loadState, writeOwnRecovery])

  const handleRestoreRecovery = async () => {
    if (!pendingRecovery) return
    // Nothing typed before this point may be saved over the restored copy.
    queueRef.current?.reset()
    try {
      const saved = await saveContent(
        pendingRecovery.content,
        timeoutSignal(RECOVERY_SAVE_TIMEOUT_MS)
      )
      if (!saved) {
        toast.error("Yedek geri yüklenemedi. Lütfen tekrar dene.")
        return
      }
      const content = pendingRecovery.content
      baseUpdatedAtRef.current = saved.updatedAt
      contentVersionRef.current = saved.contentVersion
      latestContentRef.current = content
      setDocument((prev) => (prev ? { ...prev, content, ...saved } : null))
      setEditorKey((k) => k + 1)
      clearRecovery(documentId)
      setPendingRecovery(null)
      toast.success("Yedek geri yüklendi.")
    } catch {
      toast.error("Yedek geri yüklenemedi. Lütfen tekrar dene.")
    }
  }

  const handleDiscardRecovery = () => {
    clearRecovery(documentId)
    setPendingRecovery(null)
  }

  const [outlineEditor, setOutlineEditor] = useState<TiptapEditor | null>(null)

  // Show where the open page sits: expand its ancestors in the sidebar.
  const ancestorIds = (document?.ancestors ?? []).map((a) => a.id).join(",")
  useEffect(() => {
    if (ancestorIds) useSidebar.getState().expandMany(ancestorIds.split(","))
  }, [ancestorIds])

  if (loadState === "loading") {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (loadState === "not-found") {
    return (
      <StatusScreen
        icon={FileQuestion}
        title="Sayfa Bulunamadı"
        description="Bu sayfa silinmiş olabilir ya da görüntüleme iznin yok."
      >
        <Link href="/documents" className={statusActionClass.primary}>
          Ana Sayfaya Dön
        </Link>
      </StatusScreen>
    )
  }

  if (loadState === "error" || !document) {
    return (
      <StatusScreen
        icon={WifiOff}
        title="Sayfa Yüklenemedi"
        description="Sunucuya ulaşılamadı ya da beklenmeyen bir hata oluştu."
      >
        <button
          type="button"
          onClick={() => setLoadAttempt((n) => n + 1)}
          className={statusActionClass.primary}
        >
          Tekrar Dene
        </button>
        <Link href="/documents" className={statusActionClass.secondary}>
          Ana Sayfaya Dön
        </Link>
      </StatusScreen>
    )
  }

  const canEdit = !document.isArchived && document.role !== "VIEWER"
  const showOutline = document.showOutline === true

  return (
    <div className="pb-40">
      {/* The page cannot be edited while the recovery choice is open. */}
      <div inert={pendingRecovery !== null}>
        {document.isArchived && (
          <Banner
            documentId={document.id}
            onRestore={() => updateDocument({ isArchived: false })}
          />
        )}

        {document.coverImage && (
          <Cover
            url={document.coverImage}
            onRemove={canEdit ? () => updateDocument({ coverImage: null }) : undefined}
          />
        )}

        <TopBarSlot side="start">
          <Breadcrumb
            ancestors={document.ancestors ?? []}
            current={{ title: document.title }}
          />
        </TopBarSlot>
        <TopBarSlot side="end">
          <DocumentActions
            document={document}
            getContent={() => latestContentRef.current ?? document.content}
            canShare={document.canManageSharing === true}
            saveStatus={canEdit ? saveStatus : undefined}
            readOnly={!canEdit && !document.isArchived}
            showOutline={showOutline}
            onToggleOutline={
              canEdit ? () => updateDocument({ showOutline: !showOutline }) : undefined
            }
          />
        </TopBarSlot>

        <div
          className={
            showOutline
              ? // The outline rail sits at the left edge of the page, so a wide
                // table gets all the room to its right.
                "flex items-start gap-6 md:px-8"
              : "mx-auto max-w-4xl md:px-8 lg:px-12"
          }
        >
          <div className={showOutline ? "mx-auto min-w-0 max-w-[800px] flex-1" : "min-w-0 flex-1"}>
          {/* Same side gutter as the editor text, so icon, title and text
              share one left edge. */}
          <div className="px-5 md:px-[54px]">
            <Toolbar document={document} onUpdate={updateDocument} canEdit={canEdit} />
            {/* Tags: personal, so viewers get them too; not in the trash. */}
            {!document.isArchived && <PageTags documentId={document.id} />}
            {showOutline && (
              <div className="mb-4 rounded-lg border border-border p-3 lg:hidden">
                <Outline editor={outlineEditor} />
              </div>
            )}
          </div>
          <Editor
            key={editorKey}
            documentId={documentId}
            initialContent={document.content}
            onChange={handleContentChange}
            getKnownVersion={() => contentVersionRef.current}
            hasPendingSave={() => queueRef.current?.hasPending() ?? false}
            onRemoteUpdate={(content, meta) => {
              // The editor now shows exactly what the server holds.
              latestContentRef.current = content
              contentVersionRef.current = meta.contentVersion
              baseUpdatedAtRef.current = meta.updatedAt
            }}
            onRemoteState={(state) => {
              // Trashed, restored or re-shared elsewhere: follow it here.
              setDocument((prev) =>
                prev &&
                (prev.isArchived !== state.isArchived || prev.role !== state.role)
                  ? { ...prev, isArchived: state.isArchived, role: state.role }
                  : prev
              )
            }}
            onRemoteGone={() => setLoadState("not-found")}
            editable={canEdit}
            onEditorReady={setOutlineEditor}
          />
          </div>
          {showOutline && (
            <aside
              data-wide-avoid
              className="sticky top-4 hidden w-56 shrink-0 pt-10 lg:order-first lg:block"
            >
              <Outline editor={outlineEditor} />
            </aside>
          )}
        </div>
      </div>

      {pendingRecovery && (
        <RecoveryDialog
          reason={recoveryReason}
          savedAt={pendingRecovery.savedAt}
          onRestore={handleRestoreRecovery}
          onDiscard={handleDiscardRecovery}
          onPostpone={() => setPendingRecovery(null)}
        />
      )}
    </div>
  )
}
