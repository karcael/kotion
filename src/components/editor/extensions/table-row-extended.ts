import TableRow from "@tiptap/extension-table-row"

export const TableRowExtended = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      // Row height in pixels, set by dragging the bottom edge of a row.
      height: {
        default: null,
        parseHTML: (element) => {
          const height = parseInt(element.style.height, 10)
          return Number.isFinite(height) && height > 0 ? height : null
        },
        renderHTML: (attributes) => {
          if (!attributes.height) return {}
          return { style: `height: ${attributes.height}px` }
        },
      },
    }
  },
})
