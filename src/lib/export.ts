import { generateHTML } from "@tiptap/core"
import { getEditorExtensions } from "@/components/editor/extensions"
import {
  BLOCK_EXPORT_STYLES,
  finishBlocksForExport,
  withCurrentSubPages,
} from "@/components/editor/extensions/block-export"
import {
  MENTION_EXPORT_STYLES,
  finishMentionsForExport,
  withCurrentPageMentions,
} from "@/components/editor/extensions/mention"
import { displayTitle } from "@/lib/page-title"
import { highlightCodeForExport, MEDIA_EXPORT_STYLES } from "@/lib/media-export"

export interface ExportDoc {
  title: string
  icon: string | null
  coverImage: string | null
  content: unknown
}

export function slugify(title: string): string {
  const map: Record<string, string> = {
    ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u",
    Ç: "c", Ğ: "g", İ: "i", Ö: "o", Ş: "s", Ü: "u",
  }
  const s = title
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => map[c] ?? c)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return s || "kotion-sayfa"
}

// Self-contained content styles so the exported file renders like the editor.
const EXPORT_STYLES = `
  :root { color-scheme: light; }
  body { font-family: ui-sans-serif, system-ui, sans-serif; max-width: 820px;
    margin: 40px auto; padding: 0 20px; color: #1f2328; line-height: 1.6; }
  h1 { font-size: 2em; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; }
  img { max-width: 100%; border-radius: 8px; }
  /* Tables: the boxed look of the editor (src/app/styles/table.css) with the
     light theme colours. Cells draw their top and left lines and the table
     its right and bottom ones, so merged cells never lose a line. */
  .tableWrapper { margin: 1em 0; overflow-x: auto; }
  table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0;
    border: 0 solid #e8e8e3; border-right-width: 1px; border-bottom-width: 1px;
    border-radius: 8px; font-size: 0.9375em; }
  th, td { padding: 8px 12px; border: 0 solid #e8e8e3; border-left-width: 1px;
    border-top-width: 1px; text-align: left; vertical-align: top; overflow-wrap: break-word; }
  tr:first-child > :first-child { border-top-left-radius: 8px; }
  tr:first-child > :last-child { border-top-right-radius: 8px; }
  tr:last-child > :first-child { border-bottom-left-radius: 8px; }
  th { background-color: rgba(55, 53, 47, 0.04); font-weight: 600; }
  th > p, td > p { margin: 0; line-height: 1.6; }
  th > p + p, td > p + p { margin-top: 0.375em; }
  pre { background: #f6f8fa; padding: 12px; border-radius: 8px; overflow-x: auto; }
  code { font-family: ui-monospace, monospace; }
  blockquote { border-left: 3px solid #d0d7de; margin: 0; padding-left: 12px; color: #57606a; }
  ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  .cover { width: 100%; max-height: 280px; object-fit: cover; border-radius: 12px; margin-bottom: 24px; }
  /* Page-link block */
  .page-link-block { margin: 0.75em 0; }
  .page-link-inner { display: inline-flex; align-items: center; gap: 0.875rem; padding: 0.875rem 1.125rem;
    border-radius: 12px; border: 1px solid #e8e8e3; background: #f5f5f5; text-decoration: none; color: #37352f; }
  .page-link-icon { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px;
    border-radius: 8px; background: #ffffff; border: 1px solid #e8e8e3; font-size: 16px; }
  .page-link-title { font-weight: 500; }
  .page-link-arrow { color: #91918e; }
  /* Text and highlight colours are written inline by their marks; a highlight
     without a colour matches the editor's yellow instead of the browser's. */
  mark { background-color: #fbf0d9; color: inherit; border-radius: 2px; padding: 0.1em 0; }
  @media print { mark, [data-text-color] { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  ${BLOCK_EXPORT_STYLES}
  ${MENTION_EXPORT_STYLES}
  ${MEDIA_EXPORT_STYLES}
  @media print { body { margin: 0; max-width: none; } pre, table { page-break-inside: avoid; } }
`

export function buildDocumentHTML(doc: ExportDoc, bodyHTML: string): string {
  const cover = doc.coverImage
    ? `<img class="cover" src="${escapeHtml(doc.coverImage)}" alt="" />`
    : ""
  // Only an emoji icon can be written as text; image and lucide icons are left
  // out instead of printing their raw value.
  const iconPrefix =
    doc.icon &&
    !doc.icon.startsWith("/") &&
    !doc.icon.startsWith("http") &&
    !doc.icon.startsWith("lucide:")
      ? `${escapeHtml(doc.icon)} `
      : ""
  const safeTitle = escapeHtml(displayTitle(doc.title))
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<style>${EXPORT_STYLES}</style></head>
<body>${cover}<h1>${iconPrefix}${safeTitle}</h1>${bodyHTML}</body></html>`
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;")
}

// True when `src` resolves to the same origin as the running app (as opposed
// to merely starting with the same characters, which `startsWith` would
// wrongly accept for e.g. https://<origin>.evil.com/...).
function isAppInternal(src: string): boolean {
  try {
    return new URL(src, location.href).origin === location.origin
  } catch {
    return false
  }
}

// Fetches an app image and returns a data: URI; falls back to the original url.
async function toDataUri(url: string): Promise<string> {
  try {
    const res = await fetch(url, { credentials: "include" })
    if (!res.ok) return url
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.onerror = () => resolve(url)
      reader.readAsDataURL(blob)
    })
  } catch {
    return url
  }
}

async function documentToHTML(doc: ExportDoc): Promise<string> {
  const content = await withCurrentPageMentions(await withCurrentSubPages(doc.content))
  let bodyHTML = generateHTML(
    (content as Record<string, unknown>) ?? { type: "doc", content: [] },
    getEditorExtensions()
  )

  // Inline app-hosted images as data URIs so the file is self-contained.
  const container = document.createElement("div")
  container.innerHTML = bodyHTML
  finishBlocksForExport(container)
  finishMentionsForExport(container)
  highlightCodeForExport(container)
  const imgs = Array.from(container.querySelectorAll("img"))
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute("src") || ""
      if (isAppInternal(src)) {
        img.setAttribute("src", await toDataUri(src))
      }
    })
  )
  bodyHTML = container.innerHTML

  let coverImage = doc.coverImage
  if (coverImage && isAppInternal(coverImage)) {
    coverImage = await toDataUri(coverImage)
  }

  return buildDocumentHTML({ ...doc, coverImage }, bodyHTML)
}

export async function exportAsHTML(doc: ExportDoc): Promise<void> {
  const html = await documentToHTML(doc)
  const blob = new Blob([html], { type: "text/html;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${slugify(doc.title)}.html`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function exportAsPDF(doc: ExportDoc): Promise<void> {
  const html = await documentToHTML(doc)
  // Hidden same-document iframe avoids popup blockers.
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.right = "0"
  iframe.style.bottom = "0"
  iframe.style.width = "0"
  iframe.style.height = "0"
  iframe.style.border = "0"
  document.body.appendChild(iframe)
  const doc2 = iframe.contentWindow?.document
  if (!doc2) {
    iframe.remove()
    return
  }
  doc2.open()
  doc2.write(html)
  doc2.close()
  // Wait for images/layout before printing.
  const win = iframe.contentWindow!
  const cleanup = () => setTimeout(() => iframe.remove(), 1000)
  win.onafterprint = cleanup
  setTimeout(() => {
    win.focus()
    win.print()
    // Fallback cleanup if onafterprint never fires.
    setTimeout(cleanup, 60000)
  }, 300)
}
