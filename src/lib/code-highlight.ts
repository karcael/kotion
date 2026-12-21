import { common, createLowlight } from "lowlight"

/**
 * The single highlighter instance: the editor's code block colours code with
 * it and the export uses it to colour the same code in the HTML file.
 */
export const lowlight = createLowlight(common)

/** The parts of a lowlight (hast) tree this module reads. */
interface HastNode {
  type: string
  value?: string
  tagName?: string
  properties?: { className?: string[] | string }
  children?: HastNode[]
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function toHtml(node: HastNode): string {
  if (node.type === "text") return escapeHtml(node.value ?? "")
  const children = (node.children ?? []).map(toHtml).join("")
  if (node.type !== "element") return children

  const raw = node.properties?.className
  const classes = Array.isArray(raw) ? raw.join(" ") : raw ?? ""
  // The highlighter only emits spans; anything else is written as its text.
  if (node.tagName !== "span") return children
  return classes
    ? `<span class="${escapeHtml(classes)}">${children}</span>`
    : `<span>${children}</span>`
}

/**
 * Highlighted HTML for a piece of code, with the same `hljs-*` classes the
 * editor shows. An empty or unknown language is detected automatically.
 */
export function highlightCodeToHtml(code: string, language: string | null | undefined): string {
  if (!code) return ""
  const tree =
    language && lowlight.registered(language)
      ? lowlight.highlight(language, code)
      : lowlight.highlightAuto(code)
  return toHtml(tree as HastNode)
}
