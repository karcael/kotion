import type { Attribute } from "@tiptap/core"
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details"
import { TextSelection } from "@tiptap/pm/state"
import type { ViewMutationRecord } from "@tiptap/pm/view"
import { ICON_CHEVRON_RIGHT, iconElement } from "./block-icons"

/*
 * Açılır Liste (toggle), built on the MIT licensed @tiptap/extension-details.
 * The package brings the schema (`details` > `detailsSummary` +
 * `detailsContent`), the keyboard behaviour (Enter in the summary of an open
 * toggle moves into the content, Enter on a closed one starts a block below,
 * Backspace at the start of the summary unwraps it, the caret skips hidden
 * content), the `setDetails` / `unsetDetails` commands and `<details>` HTML.
 *
 * Only the rendering is ours: a real button with `aria-expanded`, a chevron,
 * and visibility driven by one class on the block. The package's own view
 * toggles a `hidden` attribute through DOM events, which can get out of step
 * with the stored open state.
 */

const OPEN_CLASS = "is-open"

export const Toggle = Details.extend({
  addAttributes() {
    const parent = (this.parent?.() ?? {}) as Record<string, Attribute>
    return {
      ...parent,
      // A new toggle starts open, so what is typed into it stays visible.
      open: { ...parent.open, default: true },
    }
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const type = this.type

      const dom = document.createElement("div")
      dom.className = "toggle-block"
      dom.setAttribute("data-type", this.name)

      const button = document.createElement("button")
      button.type = "button"
      button.className = "toggle-button"
      button.contentEditable = "false"
      button.append(iconElement(ICON_CHEVRON_RIGHT, 18))

      const body = document.createElement("div")
      body.className = "toggle-body"
      dom.append(button, body)

      // `stored` is the open state in the document, `shown` what is on screen.
      // They differ only in read-only mode, where a reader may open or close
      // a toggle without changing the page.
      let stored = Boolean(node.attrs.open)
      let shown = stored

      const render = () => {
        dom.classList.toggle(OPEN_CLASS, shown)
        button.setAttribute("aria-expanded", String(shown))
        button.setAttribute("aria-label", shown ? "Listeyi Kapat" : "Listeyi Aç")
      }
      render()

      // A mouse press must not take the caret away from the text.
      button.addEventListener("mousedown", (event) => event.preventDefault())

      button.addEventListener("click", (event) => {
        event.preventDefault()
        const pos = typeof getPos === "function" ? getPos() : undefined

        if (!editor.isEditable || typeof pos !== "number") {
          shown = !shown
          render()
          return
        }

        const current = editor.state.doc.nodeAt(pos)
        if (!current || current.type !== type) return

        const open = !current.attrs.open
        const tr = editor.state.tr.setNodeAttribute(pos, "open", open)

        // Closing with the caret inside the content would leave it typing
        // into hidden text: move it to the end of the summary instead.
        const summary = current.firstChild
        if (!open && summary) {
          const contentStart = pos + 1 + summary.nodeSize
          const { from } = tr.selection
          if (from > contentStart && from < pos + current.nodeSize) {
            tr.setSelection(TextSelection.create(tr.doc, pos + summary.nodeSize))
          }
        }

        editor.view.dispatch(tr)
      })

      return {
        dom,
        contentDOM: body,
        // The button and the block's own class belong to this view, not to
        // the document.
        ignoreMutation: (mutation: ViewMutationRecord) =>
          mutation.type !== "selection" && !body.contains(mutation.target),
        // Clicks and key presses on the button are not editor input.
        stopEvent: (event: Event) => button.contains(event.target as Node),
        update: (updated) => {
          if (updated.type !== type) return false
          const open = Boolean(updated.attrs.open)
          if (open !== stored) {
            stored = open
            shown = open
            render()
          }
          return true
        },
      }
    }
  },
}).configure({
  persist: true,
  openClassName: OPEN_CLASS,
  HTMLAttributes: { class: "toggle-block" },
})

export const ToggleSummary = DetailsSummary.configure({
  HTMLAttributes: { class: "toggle-summary" },
})

// No node view: the content is a plain element that the toggle's class
// shows or hides.
export const ToggleContent = DetailsContent.extend({
  addNodeView: null,
}).configure({
  HTMLAttributes: { class: "toggle-content" },
})
