/**
 * Export support for the callout, toggle and sub-page blocks: their styles in
 * the light theme, current sub-page titles and the last touches on the HTML.
 */

import { ATTACHMENT_EXPORT_STYLES, finishAttachmentsForExport } from "./attachment"
import { EMBED_EXPORT_STYLES } from "./embed"
import { LINK_CARD_EXPORT_STYLES } from "./link-card"

/** Styles of the blocks in the exported file. */
export const BLOCK_EXPORT_STYLES = `
  /* Callout (Bilgi Kutusu) */
  .callout { display: flex; gap: 12px; margin: 1em 0; padding: 14px 16px; border-radius: 8px;
    background: #e7f0fa; color: #173f66; }
  .callout[data-tone="warning"] { background: #fbf0d9; color: #5c4306; }
  .callout[data-tone="success"] { background: #e3f2e8; color: #1d4a30; }
  .callout[data-tone="danger"] { background: #fbe6e3; color: #6e1d16; }
  .callout-icon { display: flex; flex: none; padding-top: 3px; }
  .callout-content { flex: 1; min-width: 0; }
  .callout-content > :first-child { margin-top: 0; }
  .callout-content > :last-child { margin-bottom: 0; }
  .callout a { color: inherit; }
  /* Toggle (Açılır Liste), exported open */
  details.toggle-block { margin: 1em 0; }
  details.toggle-block > summary { font-weight: 600; cursor: pointer; }
  .toggle-content { padding: 2px 0 6px 1.25em; }
  .toggle-content > :first-child { margin-top: 0.25em; }
  /* Sub-page block (Alt Sayfa Bloğu) */
  .sub-page-block { margin: 0.75em 0; }
  .sub-page-link { display: flex; align-items: center; gap: 10px; padding: 10px 12px;
    border: 1px solid #e8e8e3; border-radius: 8px; color: inherit; text-decoration: none; }
  .sub-page-icon { display: flex; flex: none; align-items: center; justify-content: center;
    width: 18px; height: 18px; color: #1a6ec0; line-height: 1; }
  .sub-page-icon img { width: 18px; height: 18px; border-radius: 3px; object-fit: cover; }
  .sub-page-title { flex: 1; min-width: 0; font-weight: 500; }
  .sub-page-label { flex: none; font-size: 14px; color: #6f6e69; }
  .sub-page-arrow { flex: none; color: #6f6e69; }
  @media print { .callout, .sub-page-block { break-inside: avoid; } }
  ${ATTACHMENT_EXPORT_STYLES}
  ${LINK_CARD_EXPORT_STYLES}
  ${EMBED_EXPORT_STYLES}
`

interface PageMeta {
  title: string
  icon: string | null
}

interface JsonNode {
  type?: unknown
  attrs?: Record<string, unknown> | null
  content?: unknown
}

const asNode = (value: unknown): JsonNode | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as JsonNode) : null

/** Ids of the pages that the document's sub-page blocks link to. */
export function subPageIds(content: unknown): string[] {
  const ids = new Set<string>()
  const walk = (value: unknown) => {
    const node = asNode(value)
    if (!node) return
    if (node.type === "subPage" && typeof node.attrs?.pageId === "string") {
      ids.add(node.attrs.pageId)
    }
    if (Array.isArray(node.content)) node.content.forEach(walk)
  }
  walk(content)
  return [...ids]
}

/** Copy of the document whose sub-page blocks carry the given titles and icons. */
export function applySubPageMeta(content: unknown, meta: Map<string, PageMeta>): unknown {
  const visit = (value: unknown): unknown => {
    const node = asNode(value)
    if (!node) return value
    let next: JsonNode = node
    const pageId = node.attrs?.pageId
    if (node.type === "subPage" && typeof pageId === "string" && meta.has(pageId)) {
      const { title, icon } = meta.get(pageId)!
      next = { ...next, attrs: { ...node.attrs, title, icon } }
    }
    if (Array.isArray(node.content)) next = { ...next, content: node.content.map(visit) }
    return next
  }
  return visit(content)
}

/**
 * Sub-page blocks store the title the page had when it was created. Fetch the
 * current title and icon of each; a page that cannot be read keeps the stored
 * values.
 */
export async function withCurrentSubPages(content: unknown): Promise<unknown> {
  const ids = subPageIds(content)
  if (ids.length === 0) return content

  const meta = new Map<string, PageMeta>()
  await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(`/api/documents/${encodeURIComponent(id)}`)
        if (!res.ok) return
        const data = await res.json()
        meta.set(id, {
          title: typeof data.title === "string" ? data.title : "",
          icon: typeof data.icon === "string" ? data.icon : null,
        })
      } catch (error) {
        console.error("Failed to read a sub-page for the export:", error)
      }
    })
  )
  return applySubPageMeta(content, meta)
}

/** Last touches on the exported body: toggles open, sub-page links absolute. */
export function finishBlocksForExport(container: HTMLElement): void {
  container.querySelectorAll("details").forEach((details) => {
    details.setAttribute("open", "")
  })
  container.querySelectorAll<HTMLAnchorElement>("a.sub-page-link").forEach((link) => {
    const href = link.getAttribute("href")
    if (href) link.setAttribute("href", new URL(href, location.origin).href)
  })
  finishAttachmentsForExport(container)
}
