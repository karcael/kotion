"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import { toast } from "sonner"
import { backgroundFetch } from "@/lib/background-fetch"
import { reportUnauthorized } from "@/lib/session-check"
import { sortTags } from "@/lib/tag-rules"

export interface TagItem {
  id: string
  name: string
  color: string
  /** Pages with this tag the user can read now, trash excluded. */
  pageCount: number
}

interface TagsStore {
  /** The signed-in user's tags, in Turkish alphabetical order. */
  tags: TagItem[]
  loaded: boolean
  /** Bumped after every change that can alter which pages a tag lists. */
  version: number
  /** The user's tag ids per page, for the pages opened in this tab. */
  pageTags: Record<string, string[]>
  /** Whether the sidebar section is open; remembered across visits. */
  sectionOpen: boolean
  /** Tags whose pages are listed in the sidebar; remembered across visits. */
  expandedTags: Record<string, boolean>
  /** Tag the search dialog filters by; cleared when the dialog closes. */
  searchTagId: string | null

  load: () => Promise<void>
  loadPageTags: (documentId: string) => Promise<void>
  createTag: (name: string, color: string) => Promise<TagItem | null>
  updateTag: (id: string, patch: { name?: string; color?: string }) => Promise<boolean>
  deleteTag: (id: string) => Promise<boolean>
  setPageTags: (documentId: string, tagIds: string[]) => Promise<boolean>
  setSectionOpen: (open: boolean) => void
  setTagExpanded: (id: string, expanded: boolean) => void
  setSearchTagId: (id: string | null) => void
}

type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string }

// One request with the app's error handling: a 401 re-checks the session
// (never raises the flag directly, see session-check.ts), other failures
// carry the server's message or the fallback.
async function send<T>(
  input: string,
  init: RequestInit & { background?: boolean },
  fallback: string
): Promise<Result<T>> {
  const { background, ...rest } = init
  try {
    const res = await (background ? backgroundFetch : fetch)(input, rest)
    if (res.status === 401) {
      void reportUnauthorized()
      return { ok: false, status: 401, error: fallback }
    }
    const body: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const message =
        body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
          ? (body as { error: string }).error
          : fallback
      return { ok: false, status: res.status, error: message }
    }
    return { ok: true, data: body as T }
  } catch (error) {
    console.error("Tag request failed:", error)
    return { ok: false, status: 0, error: fallback }
  }
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
})

// Shows a failure once per kind, and not at all for an ended session (the
// sign-in dialog takes over then).
function reportFailure(result: { status: number; error: string }, id: string) {
  if (result.status !== 401) toast.error(result.error, { id })
}

// Answers to loads started before a change must not replace its result, so
// every change bumps the generation and a load only applies its own.
let loadGeneration = 0
let loadInFlight: { generation: number; promise: Promise<void> } | null = null
// Tag changes of one page are sent one after the other, so the answers
// arrive in the order the user made the changes.
const pageQueues = new Map<string, Promise<unknown>>()

function enqueue<T>(documentId: string, task: () => Promise<T>): Promise<T> {
  const previous = pageQueues.get(documentId) ?? Promise.resolve()
  const next = previous.then(task, task)
  pageQueues.set(documentId, next)
  void next.finally(() => {
    if (pageQueues.get(documentId) === next) pageQueues.delete(documentId)
  })
  return next
}

export const useTags = create<TagsStore>()(
  persist(
    (set, get) => ({
      tags: [],
      loaded: false,
      version: 0,
      pageTags: {},
      sectionOpen: true,
      expandedTags: {},
      searchTagId: null,

      // Runs without the user doing anything (mount, focus, refresh), so it
      // goes through backgroundFetch and never renews the session.
      load: () => {
        if (loadInFlight && loadInFlight.generation === loadGeneration) {
          return loadInFlight.promise
        }
        const generation = loadGeneration
        const promise: Promise<void> = (async () => {
          const result = await send<TagItem[]>(
            "/api/tags",
            { background: true },
            "Etiketler yüklenemedi."
          )
          if (generation !== loadGeneration) return
          if (result.ok && Array.isArray(result.data)) {
            set({ tags: sortTags(result.data), loaded: true })
          }
        })().finally(() => {
          if (loadInFlight?.promise === promise) loadInFlight = null
        })
        loadInFlight = { generation, promise }
        return promise
      },

      loadPageTags: async (documentId) => {
        const result = await send<{ id: string }[]>(
          `/api/documents/${encodeURIComponent(documentId)}/tags`,
          { background: true },
          "Etiketler yüklenemedi."
        )
        if (!result.ok || !Array.isArray(result.data)) return
        const ids = result.data.map((t) => t.id)
        set((s) => ({ pageTags: { ...s.pageTags, [documentId]: ids } }))
      },

      createTag: async (name, color) => {
        const result = await send<TagItem>(
          "/api/tags",
          jsonInit("POST", { name, color }),
          "Etiket oluşturulamadı."
        )
        if (!result.ok) {
          reportFailure(result, "tag-create-error")
          return null
        }
        loadGeneration++
        const tag = result.data
        set((s) => ({ tags: sortTags([...s.tags.filter((t) => t.id !== tag.id), tag]) }))
        return tag
      },

      updateTag: async (id, patch) => {
        const result = await send<TagItem>(
          `/api/tags/${encodeURIComponent(id)}`,
          jsonInit("PATCH", patch),
          "Etiket güncellenemedi."
        )
        if (!result.ok) {
          reportFailure(result, "tag-update-error")
          if (result.status === 404) void get().load()
          return false
        }
        loadGeneration++
        const tag = result.data
        set((s) => ({ tags: sortTags(s.tags.map((t) => (t.id === id ? tag : t))) }))
        return true
      },

      deleteTag: async (id) => {
        const result = await send<{ success: boolean }>(
          `/api/tags/${encodeURIComponent(id)}`,
          { method: "DELETE" },
          "Etiket silinemedi."
        )
        // Already gone (another tab): the outcome the user wanted.
        if (!result.ok && result.status !== 404) {
          reportFailure(result, "tag-delete-error")
          return false
        }
        loadGeneration++
        set((s) => {
          const pageTags: Record<string, string[]> = {}
          for (const [doc, ids] of Object.entries(s.pageTags)) {
            pageTags[doc] = ids.filter((t) => t !== id)
          }
          const expandedTags = { ...s.expandedTags }
          delete expandedTags[id]
          return {
            tags: s.tags.filter((t) => t.id !== id),
            pageTags,
            expandedTags,
            searchTagId: s.searchTagId === id ? null : s.searchTagId,
            version: s.version + 1,
          }
        })
        return true
      },

      setPageTags: async (documentId, tagIds) => {
        const previous = get().pageTags[documentId]
        // Shown at once; put back if the server refuses.
        set((s) => ({ pageTags: { ...s.pageTags, [documentId]: tagIds } }))
        const result = await enqueue(documentId, () =>
          send<{ id: string }[]>(
            `/api/documents/${encodeURIComponent(documentId)}/tags`,
            jsonInit("PUT", { tagIds }),
            "Etiketler kaydedilemedi."
          )
        )
        if (!result.ok || !Array.isArray(result.data)) {
          // Undo the optimistic change unless a later one replaced it, then
          // ask the server what the page carries now.
          set((s) => {
            if (s.pageTags[documentId] !== tagIds) return s
            const pageTags = { ...s.pageTags }
            if (previous) pageTags[documentId] = previous
            else delete pageTags[documentId]
            return { pageTags }
          })
          void get().loadPageTags(documentId)
          if (!result.ok) reportFailure(result, "page-tags-error")
          // A tag deleted elsewhere: bring the list up to date.
          if (!result.ok && result.status === 404) void get().load()
          return false
        }
        const ids = result.data.map((t) => t.id)
        loadGeneration++
        set((s) => ({
          // A newer change made meanwhile stays on screen; its own answer follows.
          pageTags:
            s.pageTags[documentId] === tagIds
              ? { ...s.pageTags, [documentId]: ids }
              : s.pageTags,
          version: s.version + 1,
        }))
        // Page counts changed.
        void get().load()
        return true
      },

      setSectionOpen: (open) => set({ sectionOpen: open }),

      setSearchTagId: (id) => set({ searchTagId: id }),

      setTagExpanded: (id, expanded) =>
        set((s) => {
          const next = { ...s.expandedTags }
          if (expanded) next[id] = true
          else delete next[id]
          return { expandedTags: next }
        }),
    }),
    {
      name: "kotion-tags",
      partialize: (s) => ({ sectionOpen: s.sectionOpen, expandedTags: s.expandedTags }),
      // Read after mounting (TagSection calls rehydrate), so the first client
      // render matches the server's and hydration does not mismatch.
      skipHydration: true,
    }
  )
)
