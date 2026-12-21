import { MENTION_NODE, mentionText } from "./date-mention"

// Block-level node types that should be separated by a newline in plain text.
const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "listItem",
  "taskItem",
  "blockquote",
  "codeBlock",
  "tableRow",
  "column",
  // The summary line of a toggle (Açılır Liste) holds text directly.
  "detailsSummary",
  "attachment",
  "linkCard",
])

// Atom blocks whose searchable words live in attributes. A Map, not an
// object: node types come from stored documents, and a type such as
// "constructor" must not find a property of Object.prototype.
const ATTRIBUTE_TEXT = new Map<string, readonly string[]>([
  ["attachment", ["name"]],
  ["linkCard", ["title", "description"]],
])

interface TiptapNode {
  type?: unknown
  text?: unknown
  attrs?: Record<string, unknown> | null
  content?: unknown
}

/**
 * Derives readable plain text from a Tiptap JSON document. Text nodes are
 * concatenated; block-level nodes are separated by newlines so words do not run
 * together and snippets read naturally. Used for content search indexing.
 *
 * Page mentions are left out: their stored title may name a page the reader
 * cannot open, and search snippets show this text to everyone who can read
 * the page.
 */
export function extractPlainText(doc: unknown): string {
  if (!doc || typeof doc !== "object") return ""
  const parts: string[] = []

  const walk = (value: unknown) => {
    // Stored documents are not trusted to be well formed.
    if (!value || typeof value !== "object" || Array.isArray(value)) return
    const node = value as TiptapNode
    if (typeof node.text === "string") {
      parts.push(node.text)
    }
    // Inline date and person mentions keep their text in attributes.
    if (node.type !== MENTION_NODE.page) {
      const mention = mentionText(node)
      if (mention) parts.push(mention)
    }
    const keys = typeof node.type === "string" ? ATTRIBUTE_TEXT.get(node.type) : undefined
    for (const key of keys ?? []) {
      const attrs = node.attrs
      const text = attrs && typeof attrs === "object" ? attrs[key] : undefined
      if (typeof text === "string" && text) parts.push(text, " ")
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child)
    }
    if (typeof node.type === "string" && BLOCK_TYPES.has(node.type)) {
      parts.push("\n")
    }
  }

  walk(doc)

  return parts
    .join("")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n")
    .trim()
}
