"use client"

import { Node, mergeAttributes, type Editor, type Range } from "@tiptap/core"
import type { DOMOutputSpec } from "@tiptap/pm/model"
import type { Transaction } from "@tiptap/pm/state"
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import { ChevronRight } from "lucide-react"
import { toast } from "sonner"
import { PageIcon } from "@/components/page-icon"
import { isSafeId } from "@/lib/attachment-rules"
import { createPage } from "@/lib/create-page"
import { UNTITLED, displayTitle } from "@/lib/page-title"
import { useDocumentMeta } from "@/stores/use-document-meta"
import { useSidebar } from "@/stores/use-sidebar"
import { ICON_CHEVRON_RIGHT, ICON_FILE_TEXT, iconSpec } from "./block-icons"

export interface SubPageStorage {
  /** The page the editor shows; new sub-pages are created under it. */
  parentId: string | null
}

declare module "@tiptap/core" {
  interface Storage {
    subPage: SubPageStorage
  }
}

/** Tells the editor which page it shows. Call it whenever that page changes. */
export function setSubPageParent(editor: Editor, parentId: string | null): void {
  editor.storage.subPage.parentId = parentId
}

const SUB_PAGE_LABEL = "Alt sayfa"

export interface SubPageAttrs {
  pageId: string | null
  title: string
  icon: string | null
}

/**
 * The stored attributes in a form that is safe to show and to write out.
 * Documents are written by any editor of the page and arrive as any JSON:
 * a page id that is not a plain id gets no link, a title or icon that is not
 * a string is replaced. The stored values themselves are not changed.
 */
export function normalizeSubPageAttrs(attrs: Record<string, unknown>): SubPageAttrs {
  return {
    pageId: isSafeId(attrs.pageId) ? attrs.pageId : null,
    title: typeof attrs.title === "string" ? attrs.title : UNTITLED,
    icon: typeof attrs.icon === "string" && attrs.icon ? attrs.icon : null,
  }
}

function SubPageView({ node }: ReactNodeViewProps) {
  const {
    pageId,
    title: snapshotTitle,
    icon: snapshotIcon,
  } = normalizeSubPageAttrs(node.attrs)

  // Live title and icon: follows renames through the sidebar refresh and the
  // title overrides written while a title is being typed.
  const meta = useDocumentMeta(pageId, { title: snapshotTitle, icon: snapshotIcon })

  return (
    <NodeViewWrapper data-type="sub-page" className="sub-page-block">
      <a
        href={pageId ? `/documents/${pageId}` : undefined}
        className="sub-page-link"
        data-page-navigate={pageId ?? undefined}
        draggable={false}
      >
        <span className="sub-page-icon">
          <PageIcon icon={meta.icon} size={18} />
        </span>
        <span className="sub-page-title">{displayTitle(meta.title)}</span>
        <span className="sub-page-label">{SUB_PAGE_LABEL}</span>
        <ChevronRight className="sub-page-arrow" aria-hidden="true" />
      </a>
    </NodeViewWrapper>
  )
}

/**
 * The page's own emoji (as text) or picture; anything else gets a generic
 * page icon.
 */
function iconOutput(icon: unknown): DOMOutputSpec | string {
  if (typeof icon === "string" && icon) {
    if (icon.startsWith("/") || icon.startsWith("http")) {
      return ["img", { src: icon, alt: "", class: "sub-page-image" }]
    }
    if (!icon.startsWith("lucide:")) return icon
  }
  return iconSpec(ICON_FILE_TEXT, 18)
}

/** Alt Sayfa Bloğu: a link to a page that was created under this one. */
export const SubPage = Node.create<Record<string, never>, SubPageStorage>({
  name: "subPage",
  group: "block",
  atom: true,

  addStorage() {
    return { parentId: null }
  },

  addAttributes() {
    return {
      pageId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-page-id"),
        renderHTML: (attributes) =>
          isSafeId(attributes.pageId) ? { "data-page-id": attributes.pageId } : {},
      },
      // Snapshot of the title and icon, shown until the live values arrive.
      title: {
        default: UNTITLED,
        parseHTML: (element) =>
          element.querySelector(".sub-page-title")?.textContent ?? UNTITLED,
        renderHTML: () => ({}),
      },
      icon: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-icon"),
        renderHTML: (attributes) =>
          typeof attributes.icon === "string" && attributes.icon
            ? { "data-icon": attributes.icon }
            : {},
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="sub-page"]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const { pageId, title, icon } = normalizeSubPageAttrs(node.attrs)
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "sub-page", class: "sub-page-block" }),
      [
        "a",
        pageId
          ? { href: `/documents/${pageId}`, class: "sub-page-link", "data-page-navigate": pageId }
          : { class: "sub-page-link" },
        ["span", { class: "sub-page-icon" }, iconOutput(icon)],
        ["span", { class: "sub-page-title" }, displayTitle(title)],
        ["span", { class: "sub-page-label" }, SUB_PAGE_LABEL],
        iconSpec(ICON_CHEVRON_RIGHT, 16, "sub-page-arrow"),
      ],
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(SubPageView)
  },
})

/**
 * Removes the typed slash text, creates a page under the open one and puts a
 * block that links to it where the text was. Nothing is inserted when the
 * page cannot be created; `createPage` has told the user why.
 */
export async function insertSubPage(editor: Editor, range: Range): Promise<void> {
  editor.chain().focus().deleteRange(range).run()

  const parentId = editor.storage.subPage?.parentId ?? null
  if (!parentId) {
    console.error("Sub-page block: the editor was not told which page it shows.")
    toast.error("Alt sayfa oluşturulamadı. Sayfayı yenileyip tekrar dene.")
    return
  }

  // Follow the insert position through edits made while the page is created.
  let pos = range.from
  const follow = ({
    transaction,
    appendedTransactions,
  }: {
    transaction: Transaction
    appendedTransactions: Transaction[]
  }) => {
    for (const tr of [transaction, ...appendedTransactions]) pos = tr.mapping.map(pos)
  }

  editor.on("transaction", follow)
  let pageId: string | null
  try {
    pageId = await createPage(parentId)
  } finally {
    editor.off("transaction", follow)
  }
  if (!pageId) return

  const sidebar = useSidebar.getState()
  sidebar.setExpanded(parentId, true)
  sidebar.refresh()

  if (editor.isDestroyed || !editor.isEditable) {
    toast.error("Alt sayfa oluşturuldu ama bağlantısı bu sayfaya eklenemedi.")
    return
  }

  pos = Math.min(pos, editor.state.doc.content.size)
  // Keep the caret with the new block only if the user has not moved on.
  const { selection } = editor.state
  const caretStayed = selection.empty && selection.from === pos

  const inserted = editor
    .chain()
    .insertContentAt(
      pos,
      { type: "subPage", attrs: { pageId, title: UNTITLED, icon: null } },
      { updateSelection: caretStayed }
    )
    .run()

  if (!inserted) {
    toast.error("Alt sayfa oluşturuldu ama bağlantısı bu sayfaya eklenemedi.")
  }
}
