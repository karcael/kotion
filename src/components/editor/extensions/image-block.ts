import Image from "@tiptap/extension-image"
import type { DOMOutputSpec } from "@tiptap/pm/model"
import { ReactNodeViewRenderer } from "@tiptap/react"
import { DEFAULT_IMAGE_ALIGN, parseImageAlign, parseImageWidth } from "@/lib/image-layout"
import { ImageBlockView } from "../image-block-view"
import { imageUploadPlugin } from "./image-upload"

/** The picture inside a figure, or the element itself when it is an img. */
const imgOf = (element: HTMLElement): HTMLElement | null =>
  element.tagName === "IMG" ? element : element.querySelector("img")

/**
 * The standard `image` node with a width (percent of the column), an
 * alignment and an optional caption. The name stays `image`, so documents
 * written before these attributes existed load unchanged: their images get
 * the natural size, centred, without a caption.
 */
export const ImageBlock = Image.extend({
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => imgOf(element)?.getAttribute("src") ?? null,
      },
      alt: {
        default: null,
        parseHTML: (element) => imgOf(element)?.getAttribute("alt") ?? null,
      },
      title: {
        default: null,
        parseHTML: (element) => imgOf(element)?.getAttribute("title") ?? null,
      },
      // Percent of the column; null is the natural size, at most the column.
      width: {
        default: null,
        parseHTML: (element) => parseImageWidth(element.getAttribute("data-width")),
      },
      // Kept so stored documents keep their attribute; the height follows
      // the width.
      height: {
        default: null,
        parseHTML: () => null,
      },
      align: {
        default: DEFAULT_IMAGE_ALIGN,
        parseHTML: (element) => parseImageAlign(element.getAttribute("data-align")),
      },
      // Plain text under the picture; null when there is no caption.
      caption: {
        default: null,
        parseHTML: (element) =>
          element.tagName === "FIGURE"
            ? element.querySelector("figcaption")?.textContent?.trim() || null
            : null,
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-type="image"]',
        getAttrs: (element) => {
          const src = imgOf(element as HTMLElement)?.getAttribute("src")
          return src && !src.startsWith("data:") ? null : false
        },
      },
      { tag: 'img[src]:not([src^="data:"])' },
    ]
  },

  // Used for copying and for the export; the editor shows ImageBlockView.
  renderHTML({ node }) {
    const { src, alt, title, width, align, caption } = node.attrs
    const figure = {
      "data-type": "image",
      class: "image-block",
      "data-align": align,
      "data-width": width ?? undefined,
      style: width ? `width: ${width}%` : undefined,
    }
    const img: DOMOutputSpec = ["img", { src, alt, title }]
    return caption
      ? ["figure", figure, img, ["figcaption", {}, caption]]
      : ["figure", figure, img]
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageBlockView)
  },

  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), imageUploadPlugin(this.editor)]
  },
})
