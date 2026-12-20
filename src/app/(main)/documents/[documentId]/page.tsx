"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { FileQuestion, WifiOff } from "lucide-react"
import { toast } from "sonner"
import { Toolbar } from "@/components/toolbar"
import { Cover } from "@/components/cover"
import { Banner } from "@/components/banner"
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
import { registerSaveFlusher } from "@/lib/pending-saves"
import { reportUnauthorized } from "@/lib/session-check"
import { timeoutSignal } from "@/lib/abort"

interface Crumb {
  id: string
  title: string
  icon: string | null
}

interface Document {
  id: string
  title: string
  content: unknown
  icon: string | null
  coverImage: string | null
  isArchived: boolean
  isFavorite: boolean
  updatedAt: string
  role?: string
  canManageSharing?: boolean
  ancestors?: Crumb[]
}

type LoadState = "loading" | "ready" | "not-found" | "error"

const SAVE_DEBOUNCE_MS = 1000
const RECOVERY_SAVE_TIMEOUT_MS = 10000
// How often a load that got 401 is retried when the session turns out valid.
const MAX_UNAUTHORIZED_RETRIES = 2

export default function DocumentPage() {
  const params = useParams()
  const user = useCurrentUser()
  const refreshRef = useRef(useSidebar.getState().refresh)
  refreshRef.current = useSidebar.getState().refresh
  const sessionExpired = useSession((s) => s.sessionExpired)
  const [document, setDocument] = useState<Document | null>(null)
  const [loadState, setLoadState] = useState<LoadState>("loading")
  // Bumped to load the document again (retry button, sign-in after a 401).
  const [loadAttempt, setLoadAttempt] = useState(0)
  // A local copy the user has to decide about (see decideRecovery).
  const [pendingRecovery, setPendingRecovery] = useState<RecoveryRecord | null>(
    null
  )
  // Bumped to remount the editor with replaced content.
  const [editorKey, setEditorKey] = useState(0)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const latestContentRef = useRef<unknown>(null)
  // True while the editor holds content the server has not confirmed.
  const dirtyRef = useRef(false)
  // `updatedAt` of the last server version this tab has seen or written.
  const baseUpdatedAtRef = useRef<string | null>(null)
  const wasExpiredRef = useRef(false)
  // The content save that is currently on its way to the server, if any.
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null)
  // `savedAt` of the recovery copy this tab wrote. Copies written by another
  // tab, or postponed by the user, must not be replaced or removed from here.
  const ownRecoverySavedAtRef = useRef<string | null>(null)
  const unauthorizedRetriesRef = useRef(0)
  const documentId = params?.documentId as string

  // Sends content to the server outside the normal save path (recovery).
  // Returns the new `updatedAt`, or null if the save did not succeed.
  const saveContent = useCallback(
    async (content: unknown, signal?: AbortSignal): Promise<string | null> => {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        signal,
      })
      if (!res.ok) return null
      const saved = await res.json()
      return typeof saved?.updatedAt === "string" ? saved.updatedAt : null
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
        const record = canEdit ? readRecovery(documentId) : null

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
              const updatedAt = await saveContent(
                record.content,
                timeoutSignal(RECOVERY_SAVE_TIMEOUT_MS, controller.signal)
              )
              if (updatedAt) {
                data.content = record.content
                data.updatedAt = updatedAt
                latestContentRef.current = record.content
                clearRecovery(documentId)
                toast.success("Kaydedilmemiş değişikliklerin geri yüklendi.")
              }
            } catch {
              // Save failed or timed out: keep the copy for the next attempt.
            }
          } else {
            setPendingRecovery(record)
          }
        }

        if (controller.signal.aborted) return
        baseUpdatedAtRef.current = data.updatedAt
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
      window.document.title = `${document.title || "Adsız"} - Kotion`
    }
    return () => {
      window.document.title = "Kotion"
    }
  }, [document?.title])

  // Removes the recovery copy, but only if this tab wrote it.
  const clearOwnRecovery = useCallback(() => {
    const own = ownRecoverySavedAtRef.current
    if (!own) return
    ownRecoverySavedAtRef.current = null
    if (readRecovery(documentId)?.savedAt === own) clearRecovery(documentId)
  }, [documentId])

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
          // Shared id keeps repeated debounced-save failures from stacking toasts.
          toast.error("Değişiklikler kaydedilemedi.", {
            id: "document-save-error",
          })
          return false
        }

        const saved = await res.json().catch(() => null)
        if (typeof saved?.updatedAt === "string") {
          baseUpdatedAtRef.current = saved.updatedAt
        }
        // Only clear the dirty flag if nothing was typed while the save ran.
        if ("content" in updates && latestContentRef.current === updates.content) {
          dirtyRef.current = false
          clearOwnRecovery()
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
    [documentId, clearOwnRecovery]
  )

  const handleContentChange = useCallback(
    (content: unknown) => {
      latestContentRef.current = content
      dirtyRef.current = true
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
      }
      saveTimeoutRef.current = setTimeout(() => {
        inFlightSaveRef.current = updateDocument({ content })
        // The debounce fired, so no save is pending any more. Marking that
        // keeps the unmount/unload flush from writing the same content again
        // (and from overwriting a collaborator's newer edit).
        saveTimeoutRef.current = null
      }, SAVE_DEBOUNCE_MS)
    },
    [updateDocument]
  )

  // Ctrl+S / Cmd+S: save immediately, bypass debounce
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault()
        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current)
          saveTimeoutRef.current = null
        }
        if (latestContentRef.current) {
          const ok = await updateDocument({ content: latestContentRef.current })
          if (ok) toast.success("Kaydedildi.")
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [updateDocument])

  // Send pending content when the tab is closed or reloaded. keepalive lets
  // the request outlive the page.
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (saveTimeoutRef.current && latestContentRef.current && documentId) {
        fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: latestContentRef.current }),
          keepalive: true,
        }).catch(() => {})
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [documentId])

  // Lets the app wait for this page's saves before it signs the user out:
  // sends a save that is still debounced and waits for one already under way.
  useEffect(() => {
    return registerSaveFlusher(async () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
        saveTimeoutRef.current = null
        if (latestContentRef.current) {
          inFlightSaveRef.current = updateDocument({
            content: latestContentRef.current,
          })
        }
      }
      await inFlightSaveRef.current
    })
  }, [updateDocument])

  // Runs when the session is back after having been lost with this page open.
  const resumeAfterSignIn = useCallback(async () => {
    const content = latestContentRef.current
    if (!dirtyRef.current || !content) {
      clearOwnRecovery()
      return
    }

    // Another tab or device may have changed the page while this tab was
    // signed out, so the unsaved content is not written blindly.
    try {
      const res = await fetch(`/api/documents/${documentId}`)
      if (!res.ok) return
      const server: Document = await res.json()

      const record: RecoveryRecord = {
        content,
        userId: user.id,
        savedAt: new Date().toISOString(),
        baseUpdatedAt: baseUpdatedAtRef.current,
      }
      const decision = decideRecovery(record, {
        userId: user.id,
        serverUpdatedAt: server.updatedAt,
      })

      if (decision === "apply") {
        await updateDocument({ content })
        return
      }

      // The server holds a newer version: show it, keep the unsaved content as
      // a recovery copy and let the user choose between the two.
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
        saveTimeoutRef.current = null
      }
      writeRecovery(documentId, record)
      ownRecoverySavedAtRef.current = null
      baseUpdatedAtRef.current = server.updatedAt
      latestContentRef.current = null
      dirtyRef.current = false
      setDocument(server)
      setEditorKey((k) => k + 1)
      setPendingRecovery(record)
    } catch {
      // Network error: leave the editor and the recovery copy as they are.
    }
  }, [documentId, user.id, updateDocument, clearOwnRecovery])

  // Session lost and regained while this page is open.
  useEffect(() => {
    if (!documentId) return

    if (sessionExpired) {
      wasExpiredRef.current = true
      // Keep a local copy of unsaved work in case the user does not sign in
      // again from this tab. Nothing is written when everything is saved, and
      // a copy this tab did not write (another tab's, or one the user chose to
      // decide about later) is left alone: it exists nowhere else, while this
      // tab's content is still on screen.
      if (dirtyRef.current && latestContentRef.current) {
        const existing = readRecovery(documentId)
        if (!existing || existing.savedAt === ownRecoverySavedAtRef.current) {
          const savedAt = new Date().toISOString()
          writeRecovery(documentId, {
            content: latestContentRef.current,
            userId: user.id,
            savedAt,
            baseUpdatedAt: baseUpdatedAtRef.current,
          })
          ownRecoverySavedAtRef.current = savedAt
        }
      }
      return
    }

    if (!wasExpiredRef.current) return
    wasExpiredRef.current = false

    // Signed in again in place.
    if (loadState === "loading") {
      // The page never finished loading because of the 401: load it now.
      setLoadAttempt((n) => n + 1)
      return
    }
    resumeAfterSignIn()
  }, [sessionExpired, documentId, loadState, user.id, resumeAfterSignIn])

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
        saveTimeoutRef.current = null
        // Flush pending debounced content on unmount / document switch so the
        // last edits are not dropped. No keepalive here: this is an SPA
        // navigation (the page is not unloading), so a normal fetch completes
        // and is not subject to the keepalive body-size limit.
        if (latestContentRef.current && documentId) {
          fetch(`/api/documents/${documentId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: latestContentRef.current }),
          }).catch(() => {})
        }
      }
    }
  }, [documentId])

  const handleRestoreRecovery = async () => {
    if (!pendingRecovery) return
    // Nothing typed before this point may be saved over the restored copy.
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }
    try {
      const updatedAt = await saveContent(
        pendingRecovery.content,
        timeoutSignal(RECOVERY_SAVE_TIMEOUT_MS)
      )
      if (!updatedAt) {
        toast.error("Yedek geri yüklenemedi. Lütfen tekrar dene.")
        return
      }
      const content = pendingRecovery.content
      baseUpdatedAtRef.current = updatedAt
      latestContentRef.current = content
      dirtyRef.current = false
      setDocument((prev) => (prev ? { ...prev, content, updatedAt } : null))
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
            onRemove={() => updateDocument({ coverImage: null })}
          />
        )}

        <div className="mx-auto max-w-4xl px-4 md:px-8 lg:px-12">
          <Breadcrumb
            ancestors={document.ancestors ?? []}
            current={{ title: document.title, icon: document.icon }}
          />
          <Toolbar
            document={document}
            content={document.content}
            onUpdate={updateDocument}
            canShare={document.canManageSharing === true}
          />
          <Editor
            key={editorKey}
            documentId={documentId}
            initialContent={document.content}
            onChange={handleContentChange}
            onRemoteUpdate={(content, updatedAt) => {
              // The editor now shows exactly what the server holds.
              latestContentRef.current = content
              dirtyRef.current = false
              if (updatedAt) baseUpdatedAtRef.current = updatedAt
            }}
            editable={!document.isArchived && document.role !== "VIEWER"}
          />
        </div>
      </div>

      {pendingRecovery && (
        <RecoveryDialog
          savedAt={pendingRecovery.savedAt}
          onRestore={handleRestoreRecovery}
          onDiscard={handleDiscardRecovery}
          onPostpone={() => setPendingRecovery(null)}
        />
      )}
    </div>
  )
}
