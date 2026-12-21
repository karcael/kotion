import { TableView } from "@tiptap/extension-table"
import type { Node as PMNode } from "@tiptap/pm/model"

/**
 * Table node view that marks its wrapper while columns are hidden on either
 * side, so CSS can draw an edge shadow where the table continues.
 *
 * The attributes sit on the wrapper outside the table content; TableView
 * already tells ProseMirror to ignore mutations there.
 */
export class ScrollAwareTableView extends TableView {
  private observer: ResizeObserver | null = null

  constructor(node: PMNode, cellMinWidth: number) {
    super(node, cellMinWidth)
    this.dom.addEventListener("scroll", this.syncOverflow, { passive: true })
    if (typeof ResizeObserver !== "undefined") {
      // Fires once right after observing, which sets the initial state.
      this.observer = new ResizeObserver(this.syncOverflow)
      this.observer.observe(this.dom)
      this.observer.observe(this.table)
    }
  }

  update(node: PMNode): boolean {
    const updated = super.update(node)
    if (updated) this.syncOverflow()
    return updated
  }

  destroy() {
    this.dom.removeEventListener("scroll", this.syncOverflow)
    this.observer?.disconnect()
    this.observer = null
  }

  private syncOverflow = () => {
    const { scrollLeft, scrollWidth, clientWidth } = this.dom
    this.dom.toggleAttribute("data-overflow-start", scrollLeft > 1)
    this.dom.toggleAttribute(
      "data-overflow-end",
      scrollLeft + clientWidth < scrollWidth - 1
    )
  }
}
