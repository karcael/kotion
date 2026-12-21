"use client"

import { Node, mergeAttributes } from "@tiptap/core"
import { ReactNodeViewRenderer, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react"
import type { DOMOutputSpec } from "@tiptap/pm/model"
import { ArrowRight } from "lucide-react"
import { PageIcon } from "@/components/page-icon"
import { useDocumentMeta } from "@/stores/use-document-meta"
import { UNTITLED, displayTitle } from "@/lib/page-title"

const SVG_NS = "http://www.w3.org/2000/svg"

// Path data of the lucide icons used in the serialised HTML (export and
// clipboard), where React components cannot be rendered.
const FILE_TEXT_PATHS = [
  "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
  "M14 2v5a1 1 0 0 0 1 1h5",
  "M10 9H8",
  "M16 13H8",
  "M16 17H8",
]
const ARROW_RIGHT_PATHS = ["M5 12h14", "m12 5 7 7-7 7"]

function svgIcon(paths: string[], size: number, style: string): DOMOutputSpec {
  return [
    `${SVG_NS} svg`,
    {
      width: String(size),
      height: String(size),
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      style,
    },
    ...paths.map((d): DOMOutputSpec => ["path", { d }]),
  ]
}

function PageLinkView({ node }: ReactNodeViewProps) {
  const { pageId, title: snapshotTitle, icon: snapshotIcon } = node.attrs

  const meta = useDocumentMeta(pageId, {
    title: snapshotTitle ?? "",
    icon: snapshotIcon ?? null,
  })

  const title = displayTitle(meta.title)

  return (
    <NodeViewWrapper data-type="page-link" className="page-link-block">
      <a
        href={`/documents/${pageId}`}
        className="page-link-inner"
        data-page-navigate={pageId}
      >
        <span className="page-link-icon">
          <PageIcon icon={meta.icon} size={18} />
        </span>
        <span className="page-link-title">{title}</span>
        <span className="page-link-arrow">
          <ArrowRight className="block h-4 w-4" />
        </span>
      </a>
    </NodeViewWrapper>
  )
}

export const PageLink = Node.create({
  name: "pageLink",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      pageId: { default: null },
      title: { default: UNTITLED },
      icon: { default: null },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="page-link"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    const { pageId, title, icon } = HTMLAttributes

    // Icon: the page's own emoji, otherwise a generic page icon (lucide icons
    // cannot be rendered here, so they fall back to it as well).
    const iconContent =
      icon && !icon.startsWith("/") && !icon.startsWith("http") && !icon.startsWith("lucide:")
        ? icon
        : svgIcon(FILE_TEXT_PATHS, 16, "display:block;opacity:0.5;")

    // An image icon gets its own element.
    const iconEl: DOMOutputSpec =
      icon && (icon.startsWith("/") || icon.startsWith("http"))
        ? [
            "img",
            {
              src: icon,
              alt: "",
              style:
                "width:18px;height:18px;border-radius:3px;object-fit:cover;display:block;",
            },
          ]
        : iconContent

    return [
      "div",
      mergeAttributes(
        { "data-type": "page-link", class: "page-link-block" },
        { "data-page-id": pageId }
      ),
      [
        "a",
        {
          href: `/documents/${pageId}`,
          class: "page-link-inner",
          "data-page-navigate": pageId,
        },
        ["span", { class: "page-link-icon" }, iconEl],
        ["span", { class: "page-link-title" }, displayTitle(title)],
        [
          "span",
          { class: "page-link-arrow" },
          svgIcon(ARROW_RIGHT_PATHS, 16, "display:block;"),
        ],
      ],
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView)
  },
})
