"use client"

import { useSearchShortcutLabel } from "@/hooks/use-shortcut-label"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, Loader2, Search, SearchX, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { PageIcon } from "@/components/page-icon"
import { Modal } from "@/components/ui/modal"
import { Input } from "@/components/ui/input"
import { useSearch } from "@/stores/use-search"
import { reportUnauthorized } from "@/lib/session-check"
import { foldForSearch } from "@/lib/text-fold"
import { displayTitle } from "@/lib/page-title"
import { useDebounce } from "@/hooks/use-debounce"
import { cn } from "@/lib/utils"
// Tags: filter by one of the user's tags.
import { useTags } from "@/stores/use-tags"
import { SearchTagFilter } from "@/components/tags/search-tag-filter"

interface SearchResult {
  id: string
  title: string
  icon: string | null
  parentId: string | null
  snippet: string | null
  matchedIn: "title" | "content"
}

/** The server's answer to one query, kept apart from the text being typed. */
interface SearchResponse {
  /** Text and tag filter the answer belongs to (see searchKey). */
  query: string
  results: SearchResult[]
  failed: boolean
}

const SEARCH_ERROR = "Arama yapılamadı. Lütfen tekrar dene."

// Tags: an answer is only shown for the text and tag filter it was asked for.
const searchKey = (term: string, tagId: string | null) => `${term}\u0000${tagId ?? ""}`

// Splits plain text on the query and wraps every match in a <mark>. Renders
// as React children (text nodes and elements), never dangerouslySetInnerHTML,
// so this is safe even though snippets contain raw document content.
function highlight(text: string, query: string) {
  if (!query) return text
  const parts: React.ReactNode[] = []
  // Same folding as the server search, so what matched is what lights up.
  // Folding keeps every index in place, so slices of the original line up.
  const folded = foldForSearch(text)
  const q = foldForSearch(query)
  let i = 0
  let key = 0
  while (i < text.length) {
    const idx = folded.indexOf(q, i)
    if (idx === -1) {
      parts.push(text.slice(i))
      break
    }
    if (idx > i) parts.push(text.slice(i, idx))
    parts.push(
      <mark key={key++} className="bg-transparent font-semibold text-foreground">
        {text.slice(idx, idx + q.length)}
      </mark>
    )
    i = idx + q.length
  }
  return parts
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
      {children}
    </div>
  )
}

export function SearchCommand() {
  const router = useRouter()
  const { isOpen, close } = useSearch()
  const [query, setQuery] = useState("")
  const [response, setResponse] = useState<SearchResponse | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const optionRefs = useRef<(HTMLLIElement | null)[]>([])
  const debouncedQuery = useDebounce(query, 300)
  const tagId = useTags((s) => s.searchTagId)
  const shortcut = useSearchShortcutLabel()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        useSearch.getState().toggle()
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [])

  useEffect(() => {
    const term = debouncedQuery.trim()
    if (!term && !tagId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the results for an empty query
      setResponse(null)
      return
    }
    const key = searchKey(term, tagId)
    const params = new URLSearchParams()
    if (term) params.set("q", debouncedQuery)
    if (tagId) params.set("tag", tagId)

    // Aborting keeps a slow answer to an old query from replacing the
    // results of the newer one.
    const controller = new AbortController()

    const run = async () => {
      try {
        const res = await fetch(`/api/search?${params.toString()}`, {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if (res.status === 401) {
          // The sign-in dialog takes over; no extra message is needed.
          reportUnauthorized()
          setResponse({ query: key, results: [], failed: true })
          return
        }
        if (!res.ok) throw new Error(`Search failed with status ${res.status}`)
        const data = await res.json()
        if (controller.signal.aborted) return
        setResponse({
          query: key,
          results: Array.isArray(data) ? data : [],
          failed: false,
        })
        setSelectedIndex(0)
      } catch (err) {
        if (controller.signal.aborted) return
        console.error("Search failed:", err)
        setResponse({ query: key, results: [], failed: true })
        // One toast at a time, however many queries fail in a row.
        toast.error(SEARCH_ERROR, { id: "search-error" })
      }
    }
    run()

    return () => controller.abort()
  }, [debouncedQuery, tagId])

  useEffect(() => {
    if (isOpen) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the query when the dialog closes
    setQuery("")
    useTags.getState().setSearchTagId(null)
  }, [isOpen])

  // Keep the highlighted row visible while moving with the arrow keys and
  // after a new set of results arrives.
  useEffect(() => {
    optionRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex, response])

  const handleSelect = useCallback(
    (id: string) => {
      router.push(`/documents/${id}`)
      close()
    },
    [router, close]
  )

  const term = query.trim()
  // Until the current text has its own answer the previous results stay on
  // screen, so the list never flashes "no results" while typing.
  const filtered = term !== "" || tagId !== null
  const answered = response !== null && response.query === searchKey(term, tagId)
  const loading = filtered && !answered
  const results = filtered && response && !response.failed ? response.results : []
  const active = results[selectedIndex]

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % results.length)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + results.length) % results.length)
    } else if (e.key === "Enter" && active) {
      e.preventDefault()
      handleSelect(active.id)
    }
  }

  if (!isOpen) return null

  const StatusIcon = loading ? Loader2 : Search

  let body: React.ReactNode
  if (!filtered) {
    body = (
      <ListMessage icon={Search}>
        <p>Aramak için yazmaya başla...</p>
        {shortcut && (
          <p className="pointer-coarse:hidden">
            Bu pencereyi her yerden{" "}
            <kbd className="rounded border border-border px-1.5 py-px font-sans text-xs">
              {shortcut}
            </kbd>{" "}
            ile açıp kapatabilirsin.
          </p>
        )}
      </ListMessage>
    )
  } else if (results.length > 0) {
    body = (
      <ul
        id="search-results"
        role="listbox"
        aria-label="Arama Sonuçları"
        aria-busy={loading}
        className="flex flex-col gap-px"
      >
        {results.map((result, index) => {
          const selected = index === selectedIndex
          return (
            <li
              key={result.id}
              id={`search-option-${result.id}`}
              role="option"
              aria-selected={selected}
              ref={(el) => {
                optionRefs.current[index] = el
              }}
              // Keep focus in the search field so typing can go on.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleSelect(result.id)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                selected ? "bg-accent-soft" : "hover:bg-foreground/[0.06]"
              )}
            >
              <PageIcon icon={result.icon} size={16} className="shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  {highlight(displayTitle(result.title), term)}
                </span>
                {result.snippet && (
                  <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {highlight(result.snippet, term)}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    )
  } else if (loading) {
    body = (
      <div role="status" className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Aranıyor...
      </div>
    )
  } else if (response?.failed) {
    body = <ListMessage icon={AlertCircle}>{SEARCH_ERROR}</ListMessage>
  } else {
    body = (
      <ListMessage icon={SearchX}>
        {term ? "Sonuç bulunamadı." : "Bu etikette sayfa yok."}
      </ListMessage>
    )
  }

  return (
    <Modal
      id="search"
      title="Sayfalarda Ara"
      size="lg"
      onClose={close}
      flush
      // Anchored near the top so the panel does not jump while results change.
      placement="top"
    >
      <div className="px-6 pb-3">
        <div className="relative">
          <StatusIcon
            className={cn(
              "pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground",
              loading && "animate-spin"
            )}
            aria-hidden="true"
          />
          <Input
            type="text"
            role="combobox"
            aria-label="Sayfalarda Ara"
            aria-expanded={results.length > 0}
            aria-controls={results.length > 0 ? "search-results" : undefined}
            aria-autocomplete="list"
            aria-activedescendant={active ? `search-option-${active.id}` : undefined}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Sayfa ara..."
            autoComplete="off"
            spellCheck={false}
            data-autofocus=""
            className="pl-8 pr-12"
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border px-1.5 py-px font-sans text-[11px] text-muted-foreground pointer-coarse:hidden"
          >
            Esc
          </kbd>
        </div>
        <SearchTagFilter />
      </div>

      <div className="max-h-72 overflow-y-auto border-t border-border px-3 py-2">
        {body}
      </div>
    </Modal>
  )
}
