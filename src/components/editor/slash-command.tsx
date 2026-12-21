"use client"

import { Extension, type Editor } from "@tiptap/core"
import { ReactRenderer } from "@tiptap/react"
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion"
import type { VirtualElement } from "@floating-ui/dom"
import { newBlockItems } from "./new-block-items"
import { attachmentItems } from "./attachment-items"
import { urlBlockItems } from "./url-block-items"
import { mentionItems } from "./menus/mention-menu"
import { floatPanel, type FloatingHandle } from "./menus/floating"
import type { SlashHit } from "./menus/slash-search"
import {
  coreSlashItems,
  groupItems,
  type SlashItemCallbacks,
  type SlashMenuItem,
} from "./menus/slash-items"
import { createSlashPlugins, dismissTransaction, type SlashChoice } from "./menus/slash-plugins"
import { SlashMenu, type SlashMenuHandle, type SlashMenuProps } from "./menus/slash-menu"
import { TableInsertPicker } from "./table/insert-table"

const MENU_MAX_HEIGHT = 360

type MenuProps = SuggestionProps<SlashHit<SlashMenuItem>, SlashChoice>

/** Mounts the menu at the top of the page and keeps it next to the slash. */
function renderSlashMenu() {
  let component: ReactRenderer<SlashMenuHandle, SlashMenuProps> | null = null
  let layer: HTMLDivElement | null = null
  let floating: FloatingHandle | null = null
  let latest: MenuProps | null = null
  let lastRect = new DOMRect()

  const close = () => {
    floating?.stop()
    layer?.remove()
    component?.destroy()
    floating = null
    layer = null
    component = null
    latest = null
  }

  const menuProps = (props: MenuProps): SlashMenuProps => ({
    hits: props.items,
    query: props.query,
    onChoose: (choice) => props.command(choice),
  })

  return {
    onStart: (props: MenuProps) => {
      close()
      latest = props
      component = new ReactRenderer(SlashMenu, { editor: props.editor, props: menuProps(props) })

      const panel = document.createElement("div")
      panel.className = "slash-menu-layer"
      panel.style.zIndex = "60"
      panel.appendChild(component.element)
      document.body.appendChild(panel)
      layer = panel

      const reference: VirtualElement = {
        getBoundingClientRect: () => {
          const rect = latest?.clientRect?.()
          if (rect) lastRect = rect
          return lastRect
        },
        contextElement: props.editor.view.dom,
      }
      // Placed from the menu's measured height: below the slash, or above it
      // when there is no room below, and always inside the window.
      floating = floatPanel(reference, panel, {
        placement: "bottom-start",
        fallbackPlacements: ["top-start"],
        gap: 6,
        fitHeight: (available) =>
          panel.style.setProperty(
            "--slash-menu-max-h",
            `${Math.max(120, Math.min(MENU_MAX_HEIGHT, available))}px`
          ),
      })
    },

    onUpdate: (props: MenuProps) => {
      latest = props
      component?.updateProps(menuProps(props))
      floating?.update()
    },

    onKeyDown: ({ event, range, view }: SuggestionKeyDownProps) => {
      if (event.key === "Escape") {
        // In a second step Escape goes back to the list.
        if (component?.ref?.onKeyDown(event)) return true
        // Otherwise the menu closes and the typed text stays as it is.
        view.dispatch(dismissTransaction(view.state, range.from))
        return true
      }
      return component?.ref?.onKeyDown(event) ?? false
    },

    onExit: () => close(),
  }
}

/**
 * Shows the table size picker at the cursor until a size is chosen or it is
 * closed. The picker renders into a popover of its own, so the renderer's
 * element does not need a place in the page.
 */
function openTablePicker(editor: Editor): void {
  let picker: ReactRenderer | null = null
  picker = new ReactRenderer(TableInsertPicker, {
    editor,
    props: {
      editor,
      onClose: () => {
        picker?.destroy()
        picker = null
      },
    },
  })
}

export type SlashCommandOptions = Omit<SlashItemCallbacks, "onTableRequest">

export const SlashCommand = Extension.create<SlashCommandOptions>({
  name: "slashCommand",

  addOptions() {
    return {
      onImageRequest: undefined,
      onPageLinkRequest: undefined,
    }
  },

  addProseMirrorPlugins() {
    // Grouped once, so the list without a query shows each group together
    // and the arrow keys walk the rows in the order they are drawn.
    const items = groupItems<SlashMenuItem>([
      ...coreSlashItems({
        onImageRequest: this.options.onImageRequest,
        onPageLinkRequest: this.options.onPageLinkRequest,
        onTableRequest: openTablePicker,
      }),
      ...newBlockItems,
      ...attachmentItems,
      ...urlBlockItems,
      ...mentionItems,
    ]).flatMap((group) => group.items)

    return createSlashPlugins({ editor: this.editor, items, render: renderSlashMenu })
  },
})
