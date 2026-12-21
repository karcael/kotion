"use client"

import { Node, mergeAttributes, type Editor, type Range } from "@tiptap/core"
import type { DOMOutputSpec } from "@tiptap/pm/model"
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import { ExternalLink, MapPinned, MonitorPlay, VideoOff } from "lucide-react"
import {
  EMBED_PROVIDERS,
  embedPageUrl,
  embedSrc,
  normalizeEmbedRef,
  parseEmbedInput,
  type EmbedRef,
} from "@/lib/embed-providers"

/**
 * Permissions of the frame. Scripts and the provider's own origin are
 * needed by every player; presentation for casting, popups for the
 * provider's "open on the site" links, which escape the sandbox so they open
 * as a normal tab (a sandboxed tab breaks the provider's own site). No top
 * navigation, no forms, no downloads.
 */
export const EMBED_FRAME_SANDBOX =
  "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
const FRAME_ALLOW = "fullscreen; picture-in-picture; encrypted-media"

/** Values the view and the export may use, or null when they are not trusted. */
const embedOf = (attrs: Record<string, unknown>): EmbedRef | null => normalizeEmbedRef(attrs)

function EmbedView({ node }: ReactNodeViewProps) {
  const embed = embedOf(node.attrs)
  const src = embed ? embedSrc(embed) : null
  const page = embed ? embedPageUrl(embed) : null

  if (!embed || !src) {
    return (
      <NodeViewWrapper data-type="embed" className="embed-block">
        <div className="embed-invalid">
          <VideoOff className="embed-invalid-icon" aria-hidden="true" />
          <span>Bu içerik gösterilemiyor.</span>
        </div>
      </NodeViewWrapper>
    )
  }

  const { label, kind, frameTitle } = EMBED_PROVIDERS[embed.provider]
  const Icon = kind === "video" ? MonitorPlay : MapPinned

  return (
    <NodeViewWrapper data-type="embed" data-kind={kind} className="embed-block">
      <div className="embed-frame">
        <iframe
          src={src}
          title={frameTitle}
          sandbox={EMBED_FRAME_SANDBOX}
          allow={FRAME_ALLOW}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <div className="embed-caption">
        <Icon className="embed-caption-icon" aria-hidden="true" />
        <span className="embed-caption-label">{label}</span>
        {page && (
          // Opened in a new tab by the editor's link handler.
          <a
            className="embed-caption-link"
            href={page}
            target="_blank"
            rel="noopener noreferrer nofollow"
            draggable={false}
          >
            <span>Kaynağı Aç</span>
            <ExternalLink className="embed-caption-icon" aria-hidden="true" />
          </a>
        )}
      </div>
    </NodeViewWrapper>
  )
}

/** Styles of the embed in exported HTML and PDF, where it is a link. */
export const EMBED_EXPORT_STYLES = `
  /* Embed (Video ve Gömme), exported as a link to the original page */
  .embed-block { margin: 0.75em 0; }
  .embed-link { display: flex; align-items: center; gap: 8px; padding: 10px 12px;
    border: 1px solid #e8e8e3; border-radius: 8px; color: inherit; text-decoration: none; }
  .embed-link-label { font-weight: 600; }
  .embed-link-url { min-width: 0; font-size: 14px; color: #6f6e69; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; }
  @media print { .embed-block { break-inside: avoid; } }
`

// Values are read by the parse rules below, never straight from an element
// attribute, and never written as element attributes.
const attribute = { default: null, parseHTML: () => null, renderHTML: () => ({}) }

/** Attributes for the node from an embed, as the parse rules return them. */
const toAttrs = (embed: EmbedRef) => ({ provider: embed.provider, ref: embed.ref, start: embed.start })

/** Video ve Gömme: a framed video or map from an allowed provider. */
export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      provider: attribute,
      ref: attribute,
      start: attribute,
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="embed"]',
        getAttrs: (node) => {
          const element = node as HTMLElement
          const embed = normalizeEmbedRef({
            provider: element.getAttribute("data-provider"),
            ref: element.getAttribute("data-ref"),
            start: element.getAttribute("data-start"),
          })
          return embed ? toAttrs(embed) : false
        },
      },
      {
        // A player or map frame pasted from another page becomes an embed
        // when it comes from an allowed provider; other frames are dropped.
        tag: "iframe[src]",
        getAttrs: (node) => {
          const embed = parseEmbedInput((node as HTMLElement).getAttribute("src") ?? "")
          return embed ? toAttrs(embed) : false
        },
      },
    ]
  },

  // Exported files and copies get a link to the original page, not a frame.
  renderHTML({ node, HTMLAttributes }) {
    const embed = embedOf(node.attrs)
    const page = embed ? embedPageUrl(embed) : null
    const wrapper = mergeAttributes(HTMLAttributes, {
      "data-type": "embed",
      class: "embed-block",
      "data-provider": embed?.provider,
      "data-ref": embed?.ref,
      "data-start": embed?.start ?? undefined,
    })
    if (!embed || !page) return ["div", wrapper]
    const link: DOMOutputSpec = [
      "a",
      { class: "embed-link", href: page, target: "_blank", rel: "noopener noreferrer nofollow" },
      ["span", { class: "embed-link-label" }, EMBED_PROVIDERS[embed.provider].label],
      ["span", { class: "embed-link-url" }, page],
    ]
    return ["div", wrapper, link]
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedView)
  },
})

/**
 * Puts an embed for the pasted address or snippet at `range` (an empty
 * paragraph there is replaced). Returns false when the address is not on
 * the allow list or the block cannot go there.
 */
export function insertEmbed(editor: Editor, input: string, range: Range): boolean {
  const embed = parseEmbedInput(input)
  if (!embed || !editor.isEditable) return false
  return editor
    .chain()
    .focus()
    .insertContentAt(range, { type: "embed", attrs: toAttrs(embed) })
    .run()
}
