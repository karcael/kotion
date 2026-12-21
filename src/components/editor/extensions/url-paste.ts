import { Extension, posToDOMRect, type Editor } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state"
import type { EditorView } from "@tiptap/pm/view"
import { ReactRenderer } from "@tiptap/react"
import type { VirtualElement } from "@floating-ui/dom"
import { parseEmbedInput } from "@/lib/embed-providers"
import { MAX_URL_LENGTH, toHttpUrl } from "@/lib/link-preview/address-rules"
import { floatPanel, type FloatingHandle } from "../menus/floating"
import { UrlPasteMenu, type PasteChoice, type UrlPasteMenuProps } from "../menus/url-prompt"
import { insertEmbed } from "./embed"
import { insertLinkCard } from "./link-card"

// Pasting a single address into an empty paragraph: it lands as an ordinary
// link at once, and a small menu under it offers to keep it, turn it into a
// link card, or (for an allowed provider) embed it. Escape, typing, moving
// the caret or leaving the editor closes the menu and keeps the link.

export interface UrlPasteMenuState {
  /** The pasted link text. */
  from: number
  to: number
  url: string
  choices: PasteChoice[]
  /** Highlighted entry, or -1 until an arrow key is used. */
  active: number
}

type Meta = { open: UrlPasteMenuState } | { close: true } | { active: number }

export const urlPasteKey = new PluginKey<UrlPasteMenuState | null>("urlPaste")

/** The address when the pasted text is exactly one http or https address. */
export function singlePastedUrl(text: string): string | null {
  const value = text.trim()
  if (!value || value.length > MAX_URL_LENGTH || /\s/.test(value)) return null
  if (!/^https?:\/\//i.test(value)) return null
  return toHttpUrl(value) ? value : null
}

/**
 * Where a block may replace the paragraph holding the caret: only an empty
 * paragraph, and only where its parent accepts the block there.
 */
export function emptyParagraphTarget(
  state: EditorState
): { card: boolean; embed: boolean } | null {
  const { selection, schema } = state
  if (!(selection instanceof TextSelection) || !selection.empty) return null
  const { $from } = selection
  if ($from.depth === 0 || $from.parent.type.name !== "paragraph") return null
  if ($from.parent.content.size !== 0) return null
  const container = $from.node(-1)
  const index = $from.index(-1)
  const fits = (name: string) => {
    const type = schema.nodes[name]
    return Boolean(type) && container.canReplaceWith(index, index + 1, type)
  }
  return { card: fits("linkCard"), embed: fits("embed") }
}

/** The menu state after a transaction: kept only while nothing moved. */
export function nextMenuState(
  value: UrlPasteMenuState | null,
  meta: Meta | undefined,
  docChanged: boolean,
  map: (pos: number, assoc?: number) => number,
  state: EditorState
): UrlPasteMenuState | null {
  if (meta && "open" in meta) return meta.open
  if (!value || (meta && "close" in meta)) return null

  let next = value
  if (meta && "active" in meta) next = { ...next, active: meta.active }
  if (docChanged) next = { ...next, from: map(next.from, 1), to: map(next.to, -1) }

  // Still the pasted link, with the caret right after it?
  const { selection, doc } = state
  if (!selection.empty || selection.from !== next.to) return null
  if (next.to - next.from !== next.url.length) return null
  if (doc.textBetween(next.from, next.to) !== next.url) return null
  return next
}

/** The paragraph that holds only the pasted link, as a replaceable range. */
function paragraphRange(doc: PMNode, menu: UrlPasteMenuState): { from: number; to: number } | null {
  const $pos = doc.resolve(menu.from)
  if ($pos.depth === 0 || $pos.parent.type.name !== "paragraph") return null
  if ($pos.parent.textContent !== menu.url) return null
  return { from: $pos.before(), to: $pos.after() }
}

function dispatchMeta(view: EditorView, meta: Meta) {
  view.dispatch(view.state.tr.setMeta(urlPasteKey, meta))
}

function choose(editor: Editor, view: EditorView, choice: PasteChoice) {
  const menu = urlPasteKey.getState(view.state)
  if (!menu) return
  dispatchMeta(view, { close: true })
  if (choice === "link") {
    view.focus()
    return
  }
  const range = paragraphRange(view.state.doc, menu)
  if (!range) return
  if (choice === "card") insertLinkCard(editor, menu.url, range)
  else insertEmbed(editor, menu.url, range)
}

function handlePaste(view: EditorView, event: ClipboardEvent): boolean {
  if (!view.editable) return false
  const data = event.clipboardData
  // Files (a copied picture) belong to the image upload.
  if (!data || data.files.length > 0) return false
  const url = singlePastedUrl(data.getData("text/plain"))
  if (!url) return false
  const target = emptyParagraphTarget(view.state)
  const linkType = view.state.schema.marks.link
  if (!target || !linkType) return false

  const choices: PasteChoice[] = ["link"]
  if (target.card) choices.push("card")
  if (target.embed && parseEmbedInput(url)) choices.push("embed")
  // Nothing to offer besides the link: the ordinary paste does that.
  if (choices.length === 1) return false

  const from = view.state.selection.from
  const to = from + url.length
  const tr = view.state.tr.insert(from, view.state.schema.text(url, [linkType.create({ href: url })]))
  tr.setSelection(TextSelection.create(tr.doc, to)).scrollIntoView()
  tr.setMeta(urlPasteKey, { open: { from, to, url, choices, active: -1 } } satisfies Meta)
  view.dispatch(tr)
  return true
}

function handleKeyDown(editor: Editor, view: EditorView, event: KeyboardEvent): boolean {
  const menu = urlPasteKey.getState(view.state)
  if (!menu || event.isComposing) return false
  // Shortcuts and selection keys keep their meaning; the caret move closes
  // the menu.
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false
  const count = menu.choices.length

  switch (event.key) {
    case "Escape":
      dispatchMeta(view, { close: true })
      return true
    case "ArrowDown":
      dispatchMeta(view, { active: (menu.active + 1) % count })
      return true
    case "ArrowUp":
      dispatchMeta(view, { active: menu.active <= 0 ? count - 1 : menu.active - 1 })
      return true
    case "Enter":
      if (menu.active >= 0) {
        choose(editor, view, menu.choices[menu.active])
        return true
      }
      // Nothing highlighted: Enter starts a new line as usual.
      dispatchMeta(view, { close: true })
      return false
    case "Tab":
      dispatchMeta(view, { close: true })
      return false
    default:
      // Typing moves the caret, which closes the menu.
      return false
  }
}

/** Shows the menu under the pasted link while the plugin state holds one. */
function menuView(editor: Editor, editorView: EditorView) {
  let renderer: ReactRenderer<unknown, UrlPasteMenuProps> | null = null
  let layer: HTMLDivElement | null = null
  let floating: FloatingHandle | null = null
  let lastRect = new DOMRect()

  const close = () => {
    floating?.stop()
    layer?.remove()
    renderer?.destroy()
    floating = null
    layer = null
    renderer = null
  }

  const sync = (view: EditorView) => {
    const menu = urlPasteKey.getState(view.state)
    if (!menu) {
      close()
      return
    }
    const props: UrlPasteMenuProps = {
      choices: menu.choices,
      active: menu.active,
      onChoose: (choice) => choose(editor, view, choice),
    }
    if (renderer) {
      renderer.updateProps(props)
      floating?.update()
      return
    }

    renderer = new ReactRenderer(UrlPasteMenu, { editor, props })
    layer = document.createElement("div")
    layer.style.zIndex = "60"
    layer.appendChild(renderer.element)
    document.body.appendChild(layer)

    const reference: VirtualElement = {
      getBoundingClientRect: () => {
        const current = urlPasteKey.getState(view.state)
        if (current) {
          try {
            lastRect = posToDOMRect(view, current.from, current.to)
          } catch {
            // Positions can be briefly invalid while the document changes.
          }
        }
        return lastRect
      },
      contextElement: view.dom,
    }
    floating = floatPanel(reference, layer, {
      placement: "bottom-start",
      fallbackPlacements: ["top-start"],
      gap: 6,
      hideWhenDetached: true,
    })
  }

  sync(editorView)
  return { update: sync, destroy: close }
}

export function urlPastePlugin(editor: Editor): Plugin<UrlPasteMenuState | null> {
  return new Plugin<UrlPasteMenuState | null>({
    key: urlPasteKey,
    state: {
      init: () => null,
      apply: (tr, value, _old, state) =>
        nextMenuState(
          value,
          tr.getMeta(urlPasteKey) as Meta | undefined,
          tr.docChanged,
          (pos, assoc) => tr.mapping.map(pos, assoc),
          state
        ),
    },
    view: (view) => menuView(editor, view),
    props: {
      handlePaste: (view, event) => handlePaste(view, event),
      handleKeyDown: (view, event) => handleKeyDown(editor, view, event),
      handleDOMEvents: {
        blur: (view) => {
          if (urlPasteKey.getState(view.state)) dispatchMeta(view, { close: true })
          return false
        },
      },
    },
  })
}

/**
 * Registers the paste menu. Its priority puts its key handling (arrows,
 * Enter, Escape while the menu is open) ahead of the default extensions.
 */
export const UrlPaste = Extension.create({
  name: "urlPaste",
  priority: 150,

  addProseMirrorPlugins() {
    return [urlPastePlugin(this.editor)]
  },
})
