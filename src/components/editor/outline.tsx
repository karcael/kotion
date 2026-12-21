"use client"

import { useEffect, useState } from "react"
import type { Editor } from "@tiptap/core"
import type { Transaction } from "@tiptap/pm/state"
import { cn } from "@/lib/utils"

/** One line of the page outline. */
export interface OutlineItem {
  /** Position of the heading among all headings of the page, in document order. */
  index: number
  /** Indent level: 1 to 3. Deeper headings look like level 3, so they count as 3. */
  level: 1 | 2 | 3
  text: string
}

interface JsonNode {
  type?: unknown
  text?: unknown
  attrs?: Record<string, unknown> | null
  content?: unknown
}

const asNode = (value: unknown): JsonNode | null =>
  value && typeof value === "object" ? (value as JsonNode) : null

function children(node: JsonNode): JsonNode[] {
  if (!Array.isArray(node.content)) return []
  return node.content.map(asNode).filter((child): child is JsonNode => child !== null)
}

function headingText(node: JsonNode): string {
  const parts: string[] = []
  const walk = (n: JsonNode) => {
    if (typeof n.text === "string") parts.push(n.text)
    else if (n.type === "hardBreak") parts.push(" ")
    children(n).forEach(walk)
  }
  walk(node)
  return parts.join("").replace(/\s+/g, " ").trim()
}

function headingLevel(value: unknown): 1 | 2 | 3 {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) return 1
  return Math.min(Math.floor(value), 3) as 1 | 2 | 3
}

/**
 * Turns a Tiptap JSON document into the outline of its headings. Every
 * heading is counted in `index`, so the list can be matched to the headings
 * on screen, but only those with text and outside a closed toggle are listed.
 */
export function getOutline(doc: unknown): OutlineItem[] {
  const items: OutlineItem[] = []
  let index = 0

  const walk = (node: JsonNode, hidden: boolean) => {
    if (node.type === "heading") {
      const text = headingText(node)
      if (!hidden && text) items.push({ index, level: headingLevel(node.attrs?.level), text })
      index++
      return
    }
    // A closed toggle hides its content, not its summary.
    const closed = node.type === "details" && node.attrs?.open === false
    for (const child of children(node)) {
      walk(child, hidden || (closed && child.type === "detailsContent"))
    }
  }

  const root = asNode(doc)
  if (root) walk(root, false)
  return items
}

const sameItems = (a: OutlineItem[], b: OutlineItem[]) =>
  a.length === b.length &&
  a.every(
    (item, i) =>
      item.index === b[i].index && item.level === b[i].level && item.text === b[i].text
  )

/** The heading elements on screen, in the order `OutlineItem.index` counts. */
function headingElements(editor: Editor): (HTMLElement | null)[] {
  const list: (HTMLElement | null)[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      const dom = editor.view.nodeDOM(pos)
      list.push(dom instanceof HTMLElement ? dom : null)
      return false
    }
    return !node.isTextblock
  })
  return list
}

function findScrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === "auto" || overflowY === "scroll") return node
  }
  return null
}

// A heading counts as being read once its top passes this line, measured
// from the top of the scrolling area.
const READING_LINE = 96
// How long edits are collected before the list is rebuilt.
const REBUILD_DELAY = 150

interface OutlineProps {
  editor: Editor | null
  /** Called after a heading was chosen, for example to close a drawer. */
  onNavigate?: () => void
  className?: string
}

/**
 * İçindekiler: the page's headings, indented by level. Follows edits as they
 * happen, marks the section being read and scrolls to a heading on click.
 */
export function Outline({ editor, onNavigate, className }: OutlineProps) {
  const [items, setItems] = useState<OutlineItem[]>(() =>
    editor && !editor.isDestroyed ? getOutline(editor.getJSON()) : []
  )
  const [active, setActive] = useState<number | null>(null)

  // Rebuild on every content change, own or remote. Remote content is applied
  // without an "update" event, so transactions are watched instead.
  useEffect(() => {
    if (!editor) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the list when the editor goes away
      setItems([])
      return
    }
    let timer: ReturnType<typeof setTimeout> | null = null
    const rebuild = () => {
      timer = null
      if (editor.isDestroyed) return
      const next = getOutline(editor.getJSON())
      setItems((prev) => (sameItems(prev, next) ? prev : next))
    }
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.docChanged && !timer) timer = setTimeout(rebuild, REBUILD_DELAY)
    }
    rebuild()
    editor.on("transaction", onTransaction)
    return () => {
      editor.off("transaction", onTransaction)
      if (timer) clearTimeout(timer)
    }
  }, [editor])

  // Mark the heading of the section being read.
  useEffect(() => {
    if (!editor || editor.isDestroyed || items.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the mark when there is nothing to follow
      setActive(null)
      return
    }
    // Looked up on use: the editor may not be in the page yet when this runs.
    let scroller: HTMLElement | null = null
    let frame = 0

    const measure = () => {
      frame = 0
      if (editor.isDestroyed) return
      scroller ??= findScrollParent(editor.view.dom)
      const headings = headingElements(editor)
      const area = scroller
        ? scroller.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight }
      const line = area.top + READING_LINE

      let current: number | null = null
      let lastVisible: number | null = null
      for (const item of items) {
        const element = headings[item.index]
        if (!element) continue
        const { top } = element.getBoundingClientRect()
        if (top <= line) current = item.index
        if (top < area.bottom) lastVisible = item.index
      }

      // At the very end the last headings can never reach the line.
      const box = scroller ?? document.scrollingElement
      const atEnd =
        !!box && box.scrollHeight > box.clientHeight &&
        box.scrollTop + box.clientHeight >= box.scrollHeight - 2
      if (atEnd && lastVisible !== null) current = lastVisible

      setActive(current ?? items[0].index)
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    schedule()

    // Scroll events do not bubble, but the capture phase sees every one.
    document.addEventListener("scroll", schedule, { capture: true, passive: true })
    window.addEventListener("resize", schedule)
    return () => {
      document.removeEventListener("scroll", schedule, { capture: true })
      window.removeEventListener("resize", schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [editor, items])

  const goTo = (item: OutlineItem) => {
    if (!editor || editor.isDestroyed) return
    const element = headingElements(editor)[item.index]
    if (!element) return
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    element.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" })
    setActive(item.index)
    onNavigate?.()
  }

  const minLevel = items.reduce((min, item) => Math.min(min, item.level), 3)

  return (
    <nav aria-label="İçindekiler" className={cn("toc", className)}>
      <p className="toc-label" aria-hidden="true">
        İçindekiler
      </p>
      {items.length === 0 ? (
        <p className="toc-empty">Başlık eklediğinde burada listelenir.</p>
      ) : (
        <ul className="toc-list">
          {items.map((item) => (
            <li key={item.index}>
              <button
                type="button"
                className="toc-item"
                data-depth={item.level - minLevel}
                aria-current={item.index === active ? "location" : undefined}
                onClick={() => goTo(item)}
              >
                {item.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
