"use client"

import { useState } from "react"
import { Node, mergeAttributes, type Editor } from "@tiptap/core"
import type { Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state"
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view"
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import {
  Download,
  File as FileIcon,
  FileArchive,
  FileBraces,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType,
  FileX,
  Presentation,
  Trash2,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { ConfirmModal } from "@/components/confirm-modal"
import {
  ATTACHMENT_ACCEPT,
  attachmentTypeForMime,
  attachmentUrl,
  formatFileSize,
  isSafeId,
  sanitizeAttachmentName,
  validateAttachmentFile,
  type AttachmentKind,
} from "@/lib/attachment-rules"
import { publicAttachmentUrl } from "@/lib/public-link"
import { reportUnauthorized } from "@/lib/session-check"
import { isUploadAbort, uploadAttachment } from "@/lib/upload-attachment"
import { iconElement, iconSpec, type IconShape } from "./block-icons"
import { useEditable } from "./use-editable"

// Dosya Eki: a block that stands for a file attached to the page. The file
// itself lives on the server (see /api/documents/[id]/attachments); the block
// stores its id, name, type and size. While a file uploads, a placeholder
// widget marks the spot. The widget is a decoration, not document content,
// so a half-finished or failed upload is never saved with the page.

export interface AttachmentOptions {
  /**
   * Token of the public page the editor shows, or null in the app. On a
   * public page files are downloaded through the public route under the
   * token instead of /api/attachments, which needs a session.
   */
  publicToken: string | null
}

/**
 * True for a block on a public page without an attachment of that page. The
 * server keeps nothing of such a block (no name, type or size), so it shows
 * one neutral line instead of a card with placeholder values.
 */
function isUnavailableOnPublicPage(options: AttachmentOptions, attachmentId: string | null): boolean {
  return Boolean(options.publicToken) && !attachmentId
}

/** Download address of an attachment in this editor, or null. */
function downloadUrl(options: AttachmentOptions, attachmentId: unknown): string | null {
  return options.publicToken
    ? publicAttachmentUrl(options.publicToken, attachmentId)
    : attachmentUrl(attachmentId)
}

export interface AttachmentStorage {
  /** The page the editor shows; files are attached to it. */
  documentId: string | null
}

declare module "@tiptap/core" {
  interface Storage {
    attachment: AttachmentStorage
  }
}

/** Tells the editor which page it shows. Call it whenever that page changes. */
export function setAttachmentDocument(editor: Editor, documentId: string | null): void {
  editor.storage.attachment.documentId = documentId
}

export interface AttachmentAttrs {
  attachmentId: string | null
  name: string
  mimeType: string
  size: number | null
}

const FALLBACK_LABEL = "Dosya"
const DEFAULT_MIME_TYPE = "application/octet-stream"
const NO_PAGE_ERROR = "Dosya eklenemedi. Sayfayı yenileyip tekrar dene."
const UPLOAD_ERROR = "Dosya yüklenemedi."
const MISSING_FILE = "Dosya bulunamadı."
const DOWNLOAD_ERROR = "Dosya indirilemedi. Tekrar dene."
const DELETE_ERROR = "Dosya silinemedi. Tekrar dene."
const DELETE_LABEL = "Dosyayı Kalıcı Olarak Sil"

const KIND_ICONS: Record<AttachmentKind, LucideIcon> = {
  pdf: FileText,
  document: FileType,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  text: FileText,
  data: FileBraces,
  archive: FileArchive,
  image: FileImage,
}

// Shape of lucide's Paperclip, for serialised HTML and the upload widget.
const ICON_PAPERCLIP: IconShape[] = [
  [
    "path",
    {
      d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",
    },
  ],
]

const parseSize = (value: string | null): number | null => {
  if (value === null || !/^\d{1,12}$/.test(value)) return null
  return Number(value)
}

/** A stored size that can be shown: a finite number of bytes, not negative. */
const validSize = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null

/**
 * The stored attributes in a form that is safe to show and to write out.
 * Documents are written by any editor of the page and arrive as any JSON,
 * so nothing is taken as it is: an unsafe id becomes null (no link), the
 * name is cleaned (a fallback label when it is not a string), the type must
 * be on the allow list and the size a valid number. Used by the editor view
 * and by renderHTML alike; React and ProseMirror only ever get strings.
 */
export function normalizeAttachmentAttrs(attrs: Record<string, unknown>): AttachmentAttrs {
  return {
    attachmentId: isSafeId(attrs.attachmentId) ? attrs.attachmentId : null,
    name: sanitizeAttachmentName(attrs.name),
    mimeType: attachmentTypeForMime(attrs.mimeType)?.mimeType ?? DEFAULT_MIME_TYPE,
    size: validSize(attrs.size),
  }
}

/** Type name and size, as the card shows them under the file name. */
function metaText(attrs: AttachmentAttrs): string {
  const label = attachmentTypeForMime(attrs.mimeType)?.label ?? FALLBACK_LABEL
  return attrs.size !== null ? `${label} · ${formatFileSize(attrs.size)}` : label
}

/** Starts the browser's download of a file the server just confirmed. */
function startDownload(href: string): void {
  const link = document.createElement("a")
  link.href = href
  link.download = ""
  link.style.display = "none"
  document.body.append(link)
  link.click()
  link.remove()
}

/**
 * Asks the server whether the file can still be downloaded (HEAD) and then
 * downloads it. A missing file is reported in place instead of the browser
 * saving or showing the error answer.
 */
async function downloadAttachment(href: string): Promise<void> {
  let res: Response
  try {
    res = await fetch(href, { method: "HEAD", cache: "no-store" })
  } catch {
    toast.error(DOWNLOAD_ERROR)
    return
  }
  if (res.ok) {
    startDownload(href)
    return
  }
  if (res.status === 401) {
    // The sign-in dialog takes over.
    void reportUnauthorized()
    return
  }
  toast.error(res.status === 404 ? MISSING_FILE : DOWNLOAD_ERROR)
}

/** Deletes the file on the server. True when it is gone; failures are shown. */
async function deleteAttachmentFile(attachmentId: string): Promise<boolean> {
  let res: Response
  try {
    res = await fetch(`/api/attachments/${attachmentId}`, { method: "DELETE" })
  } catch {
    toast.error(DELETE_ERROR)
    return false
  }
  if (res.ok) return true
  if (res.status === 401) {
    void reportUnauthorized()
    return false
  }
  // The route's answers are sentences meant for the user.
  const data: unknown = await res.json().catch(() => null)
  const message =
    data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
      ? (data as { error: string }).error
      : DELETE_ERROR
  toast.error(message)
  return false
}

/**
 * Takes the block away after its file was deleted. Kept out of the undo
 * history: undo would only bring back a block whose file no longer exists.
 */
function removeDeletedBlock(
  editor: Editor,
  getPos: () => number | undefined,
  attachmentId: string
): void {
  if (editor.isDestroyed) return
  const pos = getPos()
  const node = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null
  // Moved, changed or already removed meanwhile: nothing left to take away.
  if (typeof pos !== "number" || !node || node.type.name !== "attachment") return
  if (node.attrs.attachmentId !== attachmentId) return
  if (!editor.isEditable) {
    toast.error("Dosya silindi ama sayfa artık düzenlenemediği için blok kaldırılamadı.")
    return
  }
  editor.view.dispatch(
    editor.state.tr.delete(pos, pos + node.nodeSize).setMeta("addToHistory", false)
  )
}

function AttachmentView({ node, editor, getPos, extension }: ReactNodeViewProps) {
  const attrs = normalizeAttachmentAttrs(node.attrs)
  const editable = useEditable(editor)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [checking, setChecking] = useState(false)
  const type = attachmentTypeForMime(attrs.mimeType)
  const Icon = type ? KIND_ICONS[type.kind] : FileIcon
  const options = extension.options as AttachmentOptions
  const href = downloadUrl(options, attrs.attachmentId)
  const { attachmentId, name } = attrs

  const onDownload = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    // New tab, new window and "save link as" stay with the browser.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    event.preventDefault()
    if (!href || checking) return
    setChecking(true)
    try {
      await downloadAttachment(href)
    } finally {
      setChecking(false)
    }
  }

  const onConfirmDelete = async () => {
    setConfirming(false)
    if (!attachmentId || deleting) return
    setDeleting(true)
    const deleted = await deleteAttachmentFile(attachmentId)
    setDeleting(false)
    if (deleted) removeDeletedBlock(editor, getPos, attachmentId)
  }

  if (isUnavailableOnPublicPage(options, attachmentId)) {
    return (
      <NodeViewWrapper data-type="attachment" className="attachment-block">
        <div className="attachment-card is-unavailable">
          <span className="attachment-icon" aria-hidden="true">
            <FileX />
          </span>
          <span className="attachment-text">
            <span className="attachment-name">{MISSING_FILE}</span>
          </span>
        </div>
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper data-type="attachment" className="attachment-block">
      <div className="attachment-card" data-kind={type?.kind}>
        <span className="attachment-icon" aria-hidden="true">
          <Icon />
        </span>
        <span className="attachment-text">
          <span className="attachment-name" title={name}>
            {name}
          </span>
          <span className="attachment-meta">{metaText(attrs)}</span>
        </span>
        {href ? (
          // Downloads work in read-only pages too: the link is not an edit.
          <a
            className="attachment-download"
            href={href}
            download
            draggable={false}
            aria-label={`${name} dosyasını indir`}
            aria-busy={checking || undefined}
            title="İndir"
            onClick={onDownload}
          >
            <Download aria-hidden="true" />
          </a>
        ) : (
          <span className="attachment-missing">{MISSING_FILE}</span>
        )}
        {editable && attachmentId && (
          <button
            type="button"
            className="attachment-delete"
            aria-label={DELETE_LABEL}
            title={DELETE_LABEL}
            disabled={deleting}
            aria-busy={deleting || undefined}
            onClick={() => setConfirming(true)}
          >
            <Trash2 aria-hidden="true" />
          </button>
        )}
      </div>
      {confirming && (
        <ConfirmModal
          message={`"${name}" dosyasını kalıcı olarak silmek istediğine emin misin? Dosya herkes için silinir ve geri getirilemez.`}
          confirmLabel="Kalıcı Olarak Sil"
          onConfirm={() => void onConfirmDelete()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </NodeViewWrapper>
  )
}

/** Dosya Eki: a file attached to the page, with its name, type and size. */
export const Attachment = Node.create<AttachmentOptions, AttachmentStorage>({
  name: "attachment",
  group: "block",
  atom: true,

  addOptions() {
    return { publicToken: null }
  },

  addStorage() {
    return { documentId: null }
  },

  addAttributes() {
    return {
      attachmentId: {
        default: null,
        parseHTML: (element) => {
          const id = element.getAttribute("data-attachment-id")
          return isSafeId(id) ? id : null
        },
        renderHTML: (attributes) =>
          isSafeId(attributes.attachmentId)
            ? { "data-attachment-id": attributes.attachmentId }
            : {},
      },
      name: {
        default: "",
        parseHTML: (element) =>
          sanitizeAttachmentName(
            element.getAttribute("data-name") ??
              element.querySelector(".attachment-name")?.textContent
          ),
        renderHTML: (attributes) => ({ "data-name": sanitizeAttachmentName(attributes.name) }),
      },
      mimeType: {
        default: DEFAULT_MIME_TYPE,
        // Only types on the allow list survive a paste or a render.
        parseHTML: (element) =>
          attachmentTypeForMime(element.getAttribute("data-mime-type"))?.mimeType ??
          DEFAULT_MIME_TYPE,
        renderHTML: (attributes) => ({
          "data-mime-type": attachmentTypeForMime(attributes.mimeType)?.mimeType ?? DEFAULT_MIME_TYPE,
        }),
      },
      size: {
        default: null,
        parseHTML: (element) => parseSize(element.getAttribute("data-size")),
        renderHTML: (attributes) => {
          const size = validSize(attributes.size)
          return size === null ? {} : { "data-size": String(size) }
        },
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'a[data-type="attachment"]',
        // Above the link mark's "a[href]" rule (priority 50), which would
        // otherwise read the block as linked text.
        priority: 100,
      },
    ]
  },

  // Used for copying and for the export: a plain link to the download, so
  // the exported file still leads to the file.
  renderHTML({ node, HTMLAttributes }) {
    const attrs = normalizeAttachmentAttrs(node.attrs)
    if (isUnavailableOnPublicPage(this.options, attrs.attachmentId)) {
      return [
        "div",
        mergeAttributes(HTMLAttributes, { "data-type": "attachment", class: "attachment" }),
        ["span", { class: "attachment-name" }, MISSING_FILE],
      ]
    }
    const href = downloadUrl(this.options, attrs.attachmentId)
    return [
      "a",
      mergeAttributes(HTMLAttributes, {
        "data-type": "attachment",
        class: "attachment",
        ...(href ? { href } : {}),
      }),
      ["span", { class: "attachment-icon" }, iconSpec(ICON_PAPERCLIP, 18)],
      ["span", { class: "attachment-name" }, attrs.name],
      ["span", { class: "attachment-meta" }, metaText(attrs)],
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(AttachmentView)
  },

  addProseMirrorPlugins() {
    return [attachmentUploadPlugin()]
  },
})

// --- Uploads ----------------------------------------------------------------

/** The upload placeholder widget and the controls inside it. */
interface Placeholder {
  dom: HTMLElement
  showProgress: (fraction: number | null) => void
  showError: (message: string) => void
}

interface PendingUpload {
  file: File
  documentId: string
  placeholder: Placeholder
  /** Set while the request runs. */
  controller: AbortController | null
  /** The upload ended: inserted, cancelled or removed. */
  done: boolean
}

type UploadMeta = { add: { upload: PendingUpload; pos: number } } | { remove: { upload: PendingUpload } }

const attachmentUploadKey = new PluginKey<DecorationSet>("attachmentUpload")

function uploadsIn(state: EditorState): PendingUpload[] {
  return (attachmentUploadKey.getState(state)?.find() ?? []).map(
    (decoration) => decoration.spec.upload as PendingUpload
  )
}

/** True while a file is being sent (its position must not be lost). */
export function hasPendingAttachmentUploads(state: EditorState): boolean {
  return uploadsIn(state).some((upload) => upload.controller !== null)
}

function placeholderPos(state: EditorState, upload: PendingUpload): number | null {
  const found = attachmentUploadKey
    .getState(state)
    ?.find(undefined, undefined, (spec) => spec.upload === upload)
  return found && found.length > 0 ? found[0].from : null
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  el.className = className
  if (text !== undefined) el.textContent = text
  return el
}

function actionButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = element("button", "attachment-action", label)
  button.type = "button"
  button.addEventListener("click", (event) => {
    event.preventDefault()
    onClick()
  })
  return button
}

/** Builds the card shown while a file uploads, or after it failed. */
function createPlaceholder(
  name: string,
  handlers: { cancel: () => void; retry: () => void; remove: () => void }
): Placeholder {
  const dom = element("div", "attachment-block attachment-pending")
  dom.contentEditable = "false"
  const card = element("div", "attachment-card")
  // Names the buttons inside ("Vazgeç", "Kaldır") when several files upload.
  card.setAttribute("role", "group")
  card.setAttribute("aria-label", name)
  const icon = element("span", "attachment-icon")
  icon.setAttribute("aria-hidden", "true")
  const spinner = element("span", "image-upload-spinner")
  const paperclip = iconElement(ICON_PAPERCLIP, 18)
  const text = element("span", "attachment-text")
  const nameEl = element("span", "attachment-name", name)
  nameEl.title = name
  const status = element("span", "attachment-meta")
  const actions = element("span", "attachment-actions")
  text.append(nameEl, status)
  card.append(icon, text, actions)
  dom.append(card)

  const cancelButton = actionButton("Vazgeç", handlers.cancel)
  const retryButton = actionButton("Tekrar Dene", handlers.retry)
  const removeButton = actionButton("Kaldır", handlers.remove)

  return {
    dom,
    showProgress(fraction) {
      if (dom.dataset.state !== "uploading") {
        dom.dataset.state = "uploading"
        status.removeAttribute("role")
        icon.replaceChildren(spinner)
        actions.replaceChildren(cancelButton)
      }
      const next =
        fraction === null ? "Yükleniyor..." : `%${Math.floor(fraction * 100)} yüklendi`
      if (status.textContent !== next) status.textContent = next
    },
    showError(message) {
      dom.dataset.state = "failed"
      icon.replaceChildren(paperclip)
      status.textContent = message
      // Announced once, when the upload fails; progress updates are not.
      status.setAttribute("role", "alert")
      actions.replaceChildren(retryButton, removeButton)
    },
  }
}

/**
 * Puts a block at `pos`. An empty paragraph there is replaced, text is
 * split, and a code block is never entered.
 */
function insertBlockAt(tr: Transaction, pos: number, block: PMNode) {
  const $pos = tr.doc.resolve(pos)
  const parent = $pos.parent
  if (parent.type.spec.code) {
    tr.replaceRangeWith($pos.after(), $pos.after(), block)
    return
  }
  if (
    $pos.depth > 0 &&
    parent.type.name === "paragraph" &&
    parent.content.size === 0 &&
    $pos.node(-1).canReplaceWith($pos.index(-1), $pos.index(-1) + 1, block.type)
  ) {
    tr.replaceWith($pos.before(), $pos.after(), block)
    return
  }
  tr.replaceRangeWith(pos, pos, block)
}

/** Ends an upload and takes its placeholder away. */
function dropUpload(view: EditorView, upload: PendingUpload) {
  upload.done = true
  upload.controller?.abort()
  upload.controller = null
  if (!view.isDestroyed) {
    view.dispatch(view.state.tr.setMeta(attachmentUploadKey, { remove: { upload } }))
  }
}

/** Sends the file; on success the block replaces the placeholder. */
function runUpload(view: EditorView, upload: PendingUpload) {
  const controller = new AbortController()
  upload.controller = controller
  upload.placeholder.showProgress(null)

  uploadAttachment(upload.documentId, upload.file, {
    signal: controller.signal,
    onProgress: (fraction) => {
      if (upload.controller === controller) upload.placeholder.showProgress(fraction)
    },
  }).then(
    (attachment) => {
      if (upload.controller !== controller) return
      upload.controller = null
      if (upload.done || view.isDestroyed) return
      upload.done = true

      const at = placeholderPos(view.state, upload)
      const tr = view.state.tr.setMeta(attachmentUploadKey, { remove: { upload } })
      const editable = view.editable
      if (at !== null && editable) {
        const block = view.state.schema.nodes.attachment.create({
          attachmentId: attachment.id,
          name: attachment.name,
          mimeType: attachment.mimeType,
          size: attachment.size,
        } satisfies AttachmentAttrs)
        insertBlockAt(tr, at, block)
      }
      view.dispatch(tr)
      if (!editable) {
        toast.error("Dosya yüklendi ama sayfa artık düzenlenemediği için eklenemedi.")
      }
    },
    (error: unknown) => {
      if (upload.controller !== controller) return
      upload.controller = null
      if (upload.done || view.isDestroyed || isUploadAbort(error)) return
      upload.placeholder.showError(error instanceof Error ? error.message : UPLOAD_ERROR)
    }
  )
}

function retryUpload(view: EditorView, upload: PendingUpload) {
  if (upload.done || upload.controller || view.isDestroyed) return
  if (!view.editable) {
    toast.error("Sayfa artık düzenlenemiyor.")
    return
  }
  runUpload(view, upload)
}

function startUpload(view: EditorView, documentId: string, file: File, pos: number) {
  // The buttons' handlers run later, after `upload` exists.
  const upload: PendingUpload = {
    file,
    documentId,
    controller: null,
    done: false,
    placeholder: createPlaceholder(sanitizeAttachmentName(file.name), {
      cancel: () => dropUpload(view, upload),
      retry: () => retryUpload(view, upload),
      remove: () => dropUpload(view, upload),
    }),
  }

  view.dispatch(view.state.tr.setMeta(attachmentUploadKey, { add: { upload, pos } }))
  runUpload(view, upload)
}

function attachmentUploadPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: attachmentUploadKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        let next = set.map(tr.mapping, tr.doc)
        const meta = tr.getMeta(attachmentUploadKey) as UploadMeta | undefined
        if (meta && "add" in meta) {
          const widget = Decoration.widget(meta.add.pos, meta.add.upload.placeholder.dom, {
            upload: meta.add.upload,
            // The buttons inside belong to the widget, not to the editor.
            stopEvent: () => true,
            ignoreSelection: true,
          })
          next = next.add(tr.doc, [widget])
        } else if (meta && "remove" in meta) {
          next = next.remove(
            next.find(undefined, undefined, (spec) => spec.upload === meta.remove.upload)
          )
        }
        return next
      },
    },
    props: {
      decorations(state) {
        return attachmentUploadKey.getState(state)
      },
    },
    view: (editorView) => ({
      update(view, prevState) {
        const before = attachmentUploadKey.getState(prevState)
        const after = attachmentUploadKey.getState(view.state)
        if (!before || before === after) return
        // The text around a placeholder was deleted: the user removed the
        // spot, so the upload stops instead of landing somewhere else.
        const alive = new Set(uploadsIn(view.state))
        for (const decoration of before.find()) {
          const upload = decoration.spec.upload as PendingUpload
          if (!alive.has(upload) && !upload.done) {
            upload.done = true
            upload.controller?.abort()
            upload.controller = null
          }
        }
      },
      destroy() {
        // Leaving the page cancels what is still uploading.
        for (const upload of uploadsIn(editorView.state)) {
          upload.done = true
          upload.controller?.abort()
          upload.controller = null
        }
      },
    }),
  })
}

/**
 * Uploads files as attachments of the open page and inserts a block for
 * each where it lands (default: the cursor). Files that cannot be attached
 * are reported with a toast. Returns the number of uploads started.
 *
 * Call it for non-image files from the editor's paste and drop handling.
 */
export function handleAttachmentFiles(
  editor: Editor,
  files: readonly File[],
  pos?: number
): number {
  if (editor.isDestroyed || !editor.isEditable || files.length === 0) return 0

  const documentId = editor.storage.attachment?.documentId ?? null
  if (!documentId) {
    console.error("Attachment block: the editor was not told which page it shows.")
    toast.error(NO_PAGE_ERROR)
    return 0
  }

  const { view } = editor
  const size = view.state.doc.content.size
  const at = Math.max(0, Math.min(pos ?? view.state.selection.from, size))

  let started = 0
  for (const file of files) {
    const problem = validateAttachmentFile(file)
    if (problem) {
      toast.error(problem, { description: sanitizeAttachmentName(file.name) })
      continue
    }
    startUpload(view, documentId, file, at)
    started++
  }
  return started
}

// The chooser of the last "Dosya Eki" command, until a file is picked or the
// chooser is closed. Browsers without a "cancel" event leave it behind; the
// next command removes it.
let activeChooser: HTMLInputElement | null = null

/** Opens the file chooser and attaches the chosen files at the cursor. */
export function openAttachmentChooser(editor: Editor): void {
  if (!editor.storage.attachment?.documentId) {
    console.error("Attachment block: the editor was not told which page it shows.")
    toast.error(NO_PAGE_ERROR)
    return
  }

  activeChooser?.remove()
  const input = document.createElement("input")
  input.type = "file"
  input.multiple = true
  input.accept = ATTACHMENT_ACCEPT
  input.style.display = "none"
  activeChooser = input

  const cleanup = () => {
    input.remove()
    if (activeChooser === input) activeChooser = null
  }
  input.addEventListener(
    "change",
    () => {
      const files = Array.from(input.files ?? [])
      cleanup()
      if (files.length === 0 || editor.isDestroyed) return
      editor.commands.focus()
      handleAttachmentFiles(editor, files)
    },
    { once: true }
  )
  input.addEventListener("cancel", cleanup, { once: true })

  document.body.append(input)
  input.click()
}

// --- Export -----------------------------------------------------------------

/** Styles of the attachment block in the exported file (light theme). */
export const ATTACHMENT_EXPORT_STYLES = `
  /* File attachment (Dosya Eki) */
  a.attachment { display: flex; align-items: center; gap: 10px; margin: 0.75em 0;
    padding: 10px 12px; border: 1px solid #e8e8e3; border-radius: 8px;
    color: inherit; text-decoration: none; }
  .attachment-icon { display: flex; flex: none; color: #1a6ec0; }
  .attachment-name { flex: 1; min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
  .attachment-meta { flex: none; font-size: 14px; color: #6f6e69; }
  @media print { a.attachment { break-inside: avoid; } }
`

/** Makes attachment links absolute, so the exported file leads to the app. */
export function finishAttachmentsForExport(container: HTMLElement): void {
  container.querySelectorAll<HTMLAnchorElement>("a.attachment[href]").forEach((link) => {
    const href = link.getAttribute("href")
    if (href) link.setAttribute("href", new URL(href, location.origin).href)
  })
}
