import TableCell from "@tiptap/extension-table-cell"
import { cellAlignAttributes } from "../table/cell-align"
import { tableEdgesPlugin } from "../table/table-edges"

export const TableCellExtended = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...cellAlignAttributes(),
    }
  },

  // The edge classes style the borders and corners of the boxed table look.
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), tableEdgesPlugin()]
  },
})
