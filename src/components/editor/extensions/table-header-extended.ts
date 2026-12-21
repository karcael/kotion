import TableHeader from "@tiptap/extension-table-header"
import { cellAlignAttributes } from "../table/cell-align"

export const TableHeaderExtended = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...cellAlignAttributes(),
    }
  },
})
