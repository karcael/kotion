import { Table } from "@tiptap/extension-table"
import { toTableLayout } from "@/lib/table-width"

const flag = (name: string) => ({
  default: false,
  parseHTML: (element: HTMLElement) => element.hasAttribute(name),
  renderHTML: (attributes: Record<string, unknown>) => {
    const key = name === "data-pin-row" ? "pinRow" : "pinColumn"
    return attributes[key] === true ? { [name]: "" } : {}
  },
})

/**
 * The table node with its display settings: `layout` says whether the table
 * may leave the text column, `pinRow` and `pinColumn` keep the first row and
 * the first column in view while scrolling; see wide-tables.ts.
 */
export const LayoutTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      layout: {
        default: "auto",
        parseHTML: (element) => toTableLayout(element.getAttribute("data-layout")),
        renderHTML: (attributes) => {
          const layout = toTableLayout(attributes.layout)
          return layout === "auto" ? {} : { "data-layout": layout }
        },
      },
      pinRow: flag("data-pin-row"),
      pinColumn: flag("data-pin-column"),
    }
  },
})
