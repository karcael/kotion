import type { Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { TableMap } from "@tiptap/pm/tables"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

/**
 * Marks the cells on the outer edges of every table with classes.
 *
 * With merged cells the last cell of a row is not always on the right edge
 * (a cell from the row above can reach down into it), so `:last-child` style
 * selectors draw or drop the wrong borders. The table map knows the truth.
 */

export const tableEdgesKey = new PluginKey<DecorationSet>("tableEdges")

/** Edge classes of each cell, keyed by the cell position inside the table. */
export function tableEdgeClasses(table: PMNode): Map<number, string> {
  const map = TableMap.get(table)
  const classes = new Map<number, string>()
  for (const pos of new Set(map.map)) {
    const rect = map.findCell(pos)
    const names: string[] = []
    if (rect.top === 0) names.push("is-first-row")
    if (rect.bottom === map.height) names.push("is-last-row")
    if (rect.left === 0) names.push("is-first-col")
    if (rect.right === map.width) names.push("is-last-col")
    if (names.length > 0) classes.set(pos, names.join(" "))
  }
  return classes
}

function buildDecorations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.spec.tableRole === "table") {
      const tableStart = pos + 1
      for (const [cellPos, className] of tableEdgeClasses(node)) {
        const cell = node.nodeAt(cellPos)
        if (!cell) continue
        const from = tableStart + cellPos
        decorations.push(Decoration.node(from, from + cell.nodeSize, { class: className }))
      }
      // Keep descending: a cell may hold another table.
      return true
    }
    // Text blocks hold no tables; skip their inline content.
    return !node.isTextblock
  })
  return DecorationSet.create(doc, decorations)
}

export function tableEdgesPlugin() {
  return new Plugin<DecorationSet>({
    key: tableEdgesKey,
    state: {
      init: (_, { doc }) => buildDecorations(doc),
      apply: (tr, old) => (tr.docChanged ? buildDecorations(tr.doc) : old),
    },
    props: {
      decorations: (state) => tableEdgesKey.getState(state),
    },
  })
}
