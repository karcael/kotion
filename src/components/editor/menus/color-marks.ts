import Highlight from "@tiptap/extension-highlight"
import Color from "@tiptap/extension-color"
import {
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
  highlightColorAttributes,
  paletteKey,
  textColorAttributes,
} from "./text-colors"

/**
 * The highlight mark with palette keys (see text-colors.ts). The mark and its
 * `color` attribute keep their names, so saved pages load unchanged.
 */
export const PaletteHighlight = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute("data-color") || element.style.backgroundColor
          return paletteKey(HIGHLIGHT_COLORS, raw) ?? (raw || null)
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          highlightColorAttributes(attributes.color),
      },
    }
  },
}).configure({ multicolor: true })

/**
 * Text colour with palette keys. Pasted colours that are not in the palette
 * are read by the upstream parser and kept as they are.
 */
export const PaletteColor = Color.extend({
  addGlobalAttributes() {
    const upstream = this.parent?.() ?? []
    const parseUpstream = upstream[0]?.attributes.color?.parseHTML

    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const key = paletteKey(TEXT_COLORS, element.getAttribute("data-text-color"))
              if (key) return key
              const raw: unknown = parseUpstream?.(element) ?? null
              return paletteKey(TEXT_COLORS, raw) ?? (typeof raw === "string" && raw ? raw : null)
            },
            renderHTML: (attributes: Record<string, unknown>) =>
              textColorAttributes(attributes.color),
          },
        },
      },
    ]
  },
})
