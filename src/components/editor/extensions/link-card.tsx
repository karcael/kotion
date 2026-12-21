"use client"

import { useEffect, useState } from "react"
import { Node, mergeAttributes, type Editor, type Range } from "@tiptap/core"
import type { DOMOutputSpec } from "@tiptap/pm/model"
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import { Globe, Link2Off } from "lucide-react"
import { toast } from "sonner"
import { displayHost, toHttpUrl, toSafeImageUrl } from "@/lib/link-preview/address-rules"
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_SITE_LENGTH,
  MAX_TITLE_LENGTH,
  cleanText,
} from "@/lib/link-preview/parse-meta"
import { reportUnauthorized } from "@/lib/session-check"

/** Bağlantı Kartı: a link to a web page with its title, text and picture. */
export interface LinkCardAttrs {
  url: string | null
  title: string | null
  description: string | null
  image: string | null
  site: string | null
}

const text = (value: unknown) => (typeof value === "string" ? value : null)

/** The origin the app is served from, or null outside a browser. */
function appOrigin(): string | null {
  return typeof location === "undefined" ? null : location.origin
}

/** Scheme, host (without a closing dot) and port of an address. */
function originKey(value: string): string | null {
  try {
    const url = new URL(value)
    return `${url.protocol}//${url.hostname.replace(/\.$/, "")}:${url.port}`
  } catch {
    return null
  }
}

/**
 * The card's picture, or null. Besides the general rules (toSafeImageUrl),
 * a picture on the app's own origin is dropped: it would make every
 * reader's browser call the app's own GET endpoints with their session.
 */
function cardImage(value: unknown, origin: string | null): string | null {
  const image = toSafeImageUrl(value)
  if (!image || !origin) return image
  return originKey(image) === originKey(origin) ? null : image
}

/**
 * Stored values in a form that is safe to show. Documents can be written
 * by any editor of the page (or arrive as pasted HTML), so every value is
 * checked again here: the address must be http or https, the picture a
 * public http or https address that is not on the app's own origin, the
 * texts are cleaned and capped. `origin` is the app's origin; it defaults to
 * the page's own and is only passed by tests.
 */
export function sanitizeLinkCardAttrs(
  value: Record<string, unknown>,
  origin: string | null = appOrigin()
): LinkCardAttrs {
  return {
    url: toHttpUrl(value.url),
    title: cleanText(text(value.title), MAX_TITLE_LENGTH),
    description: cleanText(text(value.description), MAX_DESCRIPTION_LENGTH),
    image: cardImage(value.image, origin),
    site: cleanText(text(value.site), MAX_SITE_LENGTH),
  }
}

// ---------------------------------------------------------------------------
// Fetching the preview

type PreviewResult =
  | { kind: "ok"; values: Partial<LinkCardAttrs> }
  | { kind: "failed"; message: string | null }

const PREVIEW_FAILED = "Bu adresin önizlemesi alınamadı."

/** Asks the server for the card values of a page. Never throws. */
async function requestLinkPreview(url: string): Promise<PreviewResult> {
  let res: Response
  try {
    res = await fetch("/api/link-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    })
  } catch {
    return { kind: "failed", message: PREVIEW_FAILED }
  }

  const data: unknown = await res.json().catch(() => null)
  const body = data && typeof data === "object" ? (data as Record<string, unknown>) : {}

  if (res.status === 401) {
    // The sign-in dialog follows the session check; no second message.
    void reportUnauthorized()
    return { kind: "failed", message: null }
  }
  if (res.status === 429 && typeof body.error === "string") {
    return { kind: "failed", message: body.error }
  }
  if (!res.ok) return { kind: "failed", message: PREVIEW_FAILED }

  return {
    kind: "ok",
    values: {
      title: text(body.title),
      description: text(body.description),
      image: text(body.image),
      site: text(body.site),
    },
  }
}

interface PendingPreview {
  promise: Promise<PreviewResult>
  /** Set once a failure was shown, so two cards do not show it twice. */
  notified: boolean
}

/**
 * Previews being fetched, by address. A card inserted while its preview is
 * on the way shows a placeholder and takes the values when they arrive. A
 * settled entry stays a little longer so a view that mounts late still
 * finds it. Nothing of this is saved: a page closed meanwhile keeps a card
 * with the address and host name only.
 */
const pendingPreviews = new Map<string, PendingPreview>()
const KEEP_SETTLED_MS = 10_000

function startPreview(url: string): void {
  if (pendingPreviews.has(url)) return
  const entry: PendingPreview = { promise: requestLinkPreview(url), notified: false }
  pendingPreviews.set(url, entry)
  void entry.promise.then(() => {
    setTimeout(() => {
      if (pendingPreviews.get(url) === entry) pendingPreviews.delete(url)
    }, KEEP_SETTLED_MS)
  })
}

/**
 * Puts a link card for `url` at `range` (an empty paragraph there is
 * replaced) and fetches its preview. Returns false when the address is not
 * an http or https one or the card cannot go there.
 */
export function insertLinkCard(editor: Editor, url: string, range: Range): boolean {
  const href = toHttpUrl(url)
  if (!href || !editor.isEditable) return false
  // Started first: the card's view looks for it as soon as the card exists,
  // which can be during the insertion itself.
  startPreview(href)
  return editor
    .chain()
    .focus()
    .insertContentAt(range, {
      type: "linkCard",
      attrs: { url: href, site: displayHost(href) || null },
    })
    .run()
}

/**
 * Writes the fetched values into the card at `pos`, unless the card was
 * changed or removed meanwhile. Kept out of the undo history: undoing the
 * insertion removes the card in one step.
 */
function applyPreview(editor: Editor, pos: number, url: string, values: Partial<LinkCardAttrs>) {
  if (editor.isDestroyed || !editor.isEditable) return
  const node = editor.state.doc.nodeAt(pos)
  if (!node || node.type.name !== "linkCard" || node.attrs.url !== url || node.attrs.title) return
  const clean = sanitizeLinkCardAttrs({ ...values, url })
  const attrs = { ...node.attrs, ...clean, site: clean.site ?? node.attrs.site }
  const unchanged = (Object.keys(attrs) as (keyof LinkCardAttrs)[]).every(
    (key) => attrs[key] === node.attrs[key]
  )
  // A page that could not be read adds nothing; do not cause a save.
  if (unchanged) return
  editor.view.dispatch(
    editor.state.tr.setNodeMarkup(pos, undefined, attrs).setMeta("addToHistory", false)
  )
}

// ---------------------------------------------------------------------------
// Editor view

function LinkCardView({ node, editor, getPos }: ReactNodeViewProps) {
  const attrs = sanitizeLinkCardAttrs(node.attrs)
  const url = attrs.url
  // Taken once: only a card inserted in this tab waits for a preview.
  const [pending] = useState(() =>
    url && !attrs.title ? (pendingPreviews.get(url) ?? null) : null
  )
  const [loading, setLoading] = useState(pending !== null)
  const [brokenImage, setBrokenImage] = useState<string | null>(null)

  useEffect(() => {
    if (!pending || !url) return
    let active = true
    void pending.promise.then((result) => {
      if (!active) return
      setLoading(false)
      if (result.kind === "failed") {
        // Shown by a card that is still there, once per address.
        if (result.message && !pending.notified) {
          pending.notified = true
          toast.error(result.message)
        }
        return
      }
      const pos = getPos()
      if (typeof pos === "number") applyPreview(editor, pos, url, result.values)
    })
    return () => {
      active = false
    }
  }, [pending, url, editor, getPos])

  const host = url ? displayHost(url) : ""

  if (!url) {
    return (
      <NodeViewWrapper data-type="link-card" className="link-card-block">
        <div className="link-card is-invalid">
          <Link2Off className="link-card-invalid-icon" aria-hidden="true" />
          <span>Bu bağlantı kartı gösterilemiyor.</span>
        </div>
      </NodeViewWrapper>
    )
  }

  if (loading) {
    return (
      <NodeViewWrapper data-type="link-card" className="link-card-block">
        <div className="link-card is-loading" role="status" aria-label="Bağlantı önizlemesi yükleniyor">
          <span className="link-card-body">
            <span className="link-card-skeleton link-card-skeleton-title" />
            <span className="link-card-skeleton link-card-skeleton-line" />
            <span className="link-card-site">
              <Globe className="link-card-site-icon" aria-hidden="true" />
              <span className="link-card-host">{host}</span>
            </span>
          </span>
          <span className="link-card-media link-card-skeleton" aria-hidden="true" />
        </div>
      </NodeViewWrapper>
    )
  }

  const showImage = attrs.image !== null && brokenImage !== attrs.image

  return (
    <NodeViewWrapper data-type="link-card" className="link-card-block">
      {/* Clicks are opened in a new tab by the editor's link handler. */}
      <a
        className="link-card"
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        draggable={false}
      >
        <span className="link-card-body">
          <span className="link-card-title">{attrs.title ?? attrs.site ?? host}</span>
          {attrs.description && (
            <span className="link-card-description">{attrs.description}</span>
          )}
          <span className="link-card-site">
            <Globe className="link-card-site-icon" aria-hidden="true" />
            <span className="link-card-host">{host}</span>
          </span>
        </span>
        {showImage && (
          <span className="link-card-media">
            {/* A remote picture: no referrer, loaded when scrolled near. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attrs.image!}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setBrokenImage(attrs.image)}
            />
          </span>
        )}
      </a>
    </NodeViewWrapper>
  )
}

// ---------------------------------------------------------------------------
// Node

/** Styles of the card in exported HTML and PDF (light theme). */
export const LINK_CARD_EXPORT_STYLES = `
  /* Link card (Bağlantı Kartı) */
  .link-card-block { margin: 0.75em 0; }
  .link-card { display: flex; align-items: stretch; overflow: hidden; border: 1px solid #e8e8e3;
    border-radius: 8px; color: inherit; text-decoration: none; }
  .link-card-body { display: flex; flex: 1; flex-direction: column; gap: 4px; min-width: 0;
    padding: 12px 14px; }
  .link-card-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .link-card-description { font-size: 14px; color: #6f6e69; overflow: hidden; display: -webkit-box;
    -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .link-card-site { font-size: 13px; color: #6f6e69; overflow-wrap: anywhere; }
  .link-card-media { flex: none; width: 180px; }
  .link-card-media img { display: block; width: 100%; height: 100%; max-height: 120px; object-fit: cover;
    border-radius: 0; }
  @media (max-width: 600px) { .link-card-media { display: none; } }
  @media print { .link-card-block { break-inside: avoid; } }
`

/** The card's markup for copying and for the export; the editor shows LinkCardView. */
function cardSpec(attrs: LinkCardAttrs): DOMOutputSpec {
  const host = attrs.url ? displayHost(attrs.url) : ""
  const title: DOMOutputSpec = attrs.title
    ? ["span", { class: "link-card-title" }, attrs.title]
    : ["span", { class: "link-card-title", "data-placeholder": "" }, attrs.site ?? host]
  const body: DOMOutputSpec = [
    "span",
    { class: "link-card-body" },
    title,
    ...(attrs.description
      ? [["span", { class: "link-card-description" }, attrs.description] as DOMOutputSpec]
      : []),
    ["span", { class: "link-card-site" }, host],
  ]
  const media: DOMOutputSpec[] = attrs.image
    ? [
        [
          "span",
          { class: "link-card-media" },
          [
            "img",
            {
              class: "link-card-image",
              src: attrs.image,
              alt: "",
              loading: "lazy",
              referrerpolicy: "no-referrer",
            },
          ],
        ],
      ]
    : []
  return attrs.url
    ? [
        "a",
        { class: "link-card", href: attrs.url, target: "_blank", rel: "noopener noreferrer nofollow" },
        body,
        ...media,
      ]
    : ["div", { class: "link-card" }, body]
}

// Values are read by the parse rule below, never straight from an element
// attribute, and never written as element attributes.
const attribute = { default: null, parseHTML: () => null, renderHTML: () => ({}) }

export const LinkCard = Node.create({
  name: "linkCard",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      url: attribute,
      title: attribute,
      description: attribute,
      image: attribute,
      site: attribute,
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="link-card"]',
        getAttrs: (node) => {
          const element = node as HTMLElement
          const attrs = sanitizeLinkCardAttrs({
            url: element.querySelector("a.link-card")?.getAttribute("href"),
            title: element.querySelector(".link-card-title:not([data-placeholder])")?.textContent,
            description: element.querySelector(".link-card-description")?.textContent,
            image: element.querySelector("img.link-card-image")?.getAttribute("src"),
            site: element.getAttribute("data-site"),
          })
          // Without a usable address it is not a card; its text is kept as
          // ordinary content instead.
          return attrs.url ? { ...attrs } : false
        },
      },
    ]
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = sanitizeLinkCardAttrs(node.attrs)
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "link-card",
        class: "link-card-block",
        "data-site": attrs.site ?? undefined,
      }),
      cardSpec(attrs),
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(LinkCardView)
  },
})
