import type { Editor } from "@tiptap/core"
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model"
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state"
import { dropPoint } from "@tiptap/pm/transform"
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view"
import { toast } from "sonner"
import { isImageFile, uploadImage, validateImageFile } from "@/lib/upload-image"
import { handleAttachmentFiles } from "./attachment"

// Pasting and dropping files. Images become image blocks here; every other
// file is handed to the attachment block. While an image uploads, a placeholder
// widget marks the spot. The widget is a decoration, not document content,
// so a half-finished upload is never saved with the page.

type UploadMeta = { add: { id: object; pos: number } } | { remove: { id: object } }

const imageUploadKey = new PluginKey<DecorationSet>("imageUpload")

function placeholderDom(): HTMLElement {
  const el = document.createElement("div")
  el.className = "image-upload-placeholder"
  el.setAttribute("role", "status")
  const spinner = document.createElement("span")
  spinner.className = "image-upload-spinner"
  spinner.setAttribute("aria-hidden", "true")
  const text = document.createElement("span")
  text.textContent = "Görsel yükleniyor..."
  el.append(spinner, text)
  return el
}

/** True while an image is uploading (its position must not be lost). */
export function hasPendingImageUploads(state: EditorState): boolean {
  return (imageUploadKey.getState(state)?.find().length ?? 0) > 0
}

function placeholderPos(state: EditorState, id: object): number | null {
  const found = imageUploadKey
    .getState(state)
    ?.find(undefined, undefined, (spec) => spec.id === id)
  return found && found.length > 0 ? found[0].from : null
}

/**
 * Puts a block image at `pos`. An empty paragraph there is replaced, text
 * is split, and a code block is never entered.
 */
function insertImageAt(tr: Transaction, pos: number, image: PMNode) {
  const $pos = tr.doc.resolve(pos)
  const parent = $pos.parent
  if (parent.type.spec.code) {
    tr.replaceRangeWith($pos.after(), $pos.after(), image)
    return
  }
  if (
    $pos.depth > 0 &&
    parent.type.name === "paragraph" &&
    parent.content.size === 0 &&
    $pos.node(-1).canReplaceWith($pos.index(-1), $pos.index(-1) + 1, image.type)
  ) {
    tr.replaceWith($pos.before(), $pos.after(), image)
    return
  }
  tr.replaceRangeWith(pos, pos, image)
}

/** Uploads image files and inserts each one where its placeholder stands. */
function insertImageFiles(view: EditorView, files: File[], pos: number) {
  for (const file of files) {
    const problem = validateImageFile(file)
    if (problem) {
      toast.error(problem)
      continue
    }

    const id = {}
    view.dispatch(view.state.tr.setMeta(imageUploadKey, { add: { id, pos } }))

    uploadImage(file).then(
      (src) => {
        if (view.isDestroyed) return
        const at = placeholderPos(view.state, id)
        const tr = view.state.tr.setMeta(imageUploadKey, { remove: { id } })
        // The placeholder disappears only when the text around it was
        // deleted; the image is dropped with it, as the user removed the spot.
        if (at !== null) insertImageAt(tr, at, view.state.schema.nodes.image.create({ src }))
        view.dispatch(tr)
      },
      (error: unknown) => {
        if (!view.isDestroyed) {
          view.dispatch(view.state.tr.setMeta(imageUploadKey, { remove: { id } }))
        }
        toast.error(error instanceof Error ? error.message : "Görsel yüklenemedi.")
      }
    )
  }
}

export function imageUploadPlugin(editor: Editor): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: imageUploadKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        let next = set.map(tr.mapping, tr.doc)
        const meta = tr.getMeta(imageUploadKey) as UploadMeta | undefined
        if (meta && "add" in meta) {
          const widget = Decoration.widget(meta.add.pos, placeholderDom, { id: meta.add.id })
          next = next.add(tr.doc, [widget])
        } else if (meta && "remove" in meta) {
          next = next.remove(next.find(undefined, undefined, (spec) => spec.id === meta.remove.id))
        }
        return next
      },
    },
    props: {
      decorations(state) {
        return imageUploadKey.getState(state)
      },

      handlePaste(view, event) {
        const data = event.clipboardData
        if (!data || !view.editable) return false
        const files = Array.from(data.files)
        if (files.length === 0) return false
        // Content copied from a spreadsheet or a web page carries a picture
        // of itself as well; paste the content, not the picture.
        if (data.getData("text/html")) return false

        if (!view.state.selection.empty) view.dispatch(view.state.tr.deleteSelection())
        const images = files.filter(isImageFile)
        const others = files.filter((file) => !isImageFile(file))
        if (images.length > 0) insertImageFiles(view, images, view.state.selection.from)
        if (others.length > 0) handleAttachmentFiles(editor, others, view.state.selection.from)
        return true
      },

      handleDrop(view, event, _slice, moved) {
        if (moved || !view.editable) return false
        const files = Array.from(event.dataTransfer?.files ?? [])
        if (files.length === 0) return false
        // Taken in any case, so the browser never opens the file instead.
        event.preventDefault()

        const images = files.filter(isImageFile)
        const others = files.filter((file) => !isImageFile(file))

        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
        const target = coords?.pos ?? view.state.selection.from
        const probe = new Slice(
          Fragment.from(view.state.schema.nodes.image.create({ src: "" })),
          0,
          0
        )
        if (images.length > 0) {
          insertImageFiles(view, images, dropPoint(view.state.doc, target, probe) ?? target)
        }
        if (others.length > 0) {
          const attachmentProbe = new Slice(
            Fragment.from(view.state.schema.nodes.attachment.create()),
            0,
            0
          )
          handleAttachmentFiles(
            editor,
            others,
            dropPoint(view.state.doc, target, attachmentProbe) ?? target
          )
        }
        return true
      },
    },
  })
}
