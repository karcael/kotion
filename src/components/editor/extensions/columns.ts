import { Node, mergeAttributes } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"
import { columnsTemplate, normalizeColumnWidths } from "@/lib/column-widths"

export const MIN_COLUMNS = 2
export const MAX_COLUMNS = 4

/** Hint shown in an empty column, so it does not look like blank space. */
const EMPTY_COLUMN_HINT = "Yazmaya başla."

const clampCount = (n: number) =>
  Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, Number.isFinite(n) ? n : MIN_COLUMNS))

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      /** Inserts a columns block and puts the cursor in its first column. */
      insertColumns: (count: number) => ReturnType
    }
  }
}

// Column container node
export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column{2,4}",
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      count: {
        default: MIN_COLUMNS,
        parseHTML: (element) =>
          clampCount(parseInt(element.getAttribute("data-columns") || "", 10)),
        renderHTML: (attributes) => ({
          "data-columns": attributes.count,
        }),
      },
      // Relative column widths (percentages adding up to 100), or null for
      // equal columns. Rendered as fr fractions; see lib/column-widths.ts.
      widths: {
        default: null,
        parseHTML: (element) => {
          try {
            const raw: unknown = JSON.parse(element.getAttribute("data-widths") || "null")
            return Array.isArray(raw) ? normalizeColumnWidths(raw, raw.length) : null
          } catch {
            return null
          }
        },
        renderHTML: (attributes) => {
          // Widths that do not match the column count fall back to equal
          // columns (the data-columns rule).
          if (!normalizeColumnWidths(attributes.widths, attributes.count)) return {}
          return {
            "data-widths": JSON.stringify(attributes.widths),
            style: `grid-template-columns: ${columnsTemplate(attributes.widths, attributes.count)}`,
          }
        },
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        class: "columns-layout",
      }),
      0,
    ]
  },

  addCommands() {
    return {
      insertColumns:
        (count) =>
        ({ commands, tr }) => {
          if (!commands.insertContent(createColumnsContent(count))) return false
          // The insertion leaves the cursor at the end of the last column.
          const { $from } = tr.selection
          for (let depth = $from.depth; depth > 0; depth--) {
            if ($from.node(depth).type.name === this.name) {
              // columns > first column > its first paragraph
              const first = $from.before(depth) + 3
              tr.setSelection(TextSelection.near(tr.doc.resolve(first)))
              break
            }
          }
          return true
        },
    }
  },
})

const emptyColumnHintKey = new PluginKey<DecorationSet>("emptyColumnHint")

/** Marks the single empty paragraph of every empty column. */
function emptyColumnHints(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === "column") {
      const only = node.childCount === 1 ? node.firstChild : null
      if (only && only.type.name === "paragraph" && only.content.size === 0) {
        decorations.push(
          Decoration.node(pos + 1, pos + 1 + only.nodeSize, {
            class: "column-empty-hint",
            "data-placeholder": EMPTY_COLUMN_HINT,
          })
        )
      }
    }
    // Nothing to find inside text.
    return !node.isTextblock
  })
  return DecorationSet.create(doc, decorations)
}

// Single column node
export const Column = Node.create({
  name: "column",
  content: "block+",
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }]
  },

  renderHTML() {
    return ["div", { "data-type": "column", class: "column-block" }, 0]
  },

  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        key: emptyColumnHintKey,
        state: {
          init: (_, state) => emptyColumnHints(state.doc),
          apply: (tr, hints) => (tr.docChanged ? emptyColumnHints(tr.doc) : hints),
        },
        props: {
          // A reader cannot type, so the hint is for editors only.
          decorations: (state) =>
            editor.isEditable ? emptyColumnHintKey.getState(state) : null,
        },
      }),
    ]
  },
})

// Helper to create columns content
export function createColumnsContent(count: number) {
  const columnCount = clampCount(count)
  const columns = []
  for (let i = 0; i < columnCount; i++) {
    columns.push({
      type: "column",
      content: [{ type: "paragraph" }],
    })
  }
  return {
    type: "columns",
    attrs: { count: columnCount },
    content: columns,
  }
}
