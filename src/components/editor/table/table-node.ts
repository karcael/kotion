import { Table } from "@tiptap/extension-table"
import { toTableLayout } from "@/lib/table-width"

/**
 * The table node with a `layout` attribute, which says whether the table may
 * leave the text column; see wide-tables.ts.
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
    }
  },
})
