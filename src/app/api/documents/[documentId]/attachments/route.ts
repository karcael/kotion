import { UPLOAD_DIR } from "@/lib/upload-dir"
import { NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { mkdir, unlink, writeFile } from "fs/promises"
import { resolve, sep } from "path"
import { Prisma } from "@prisma/client"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { prisma } from "@/lib/prisma"
import { isSameOriginRequest } from "@/lib/request-origin"
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENT_BYTES,
  attachmentTypeForName,
  attachmentUrl,
  checkAttachmentContent,
  isSafeId,
  sanitizeAttachmentName,
} from "@/lib/attachment-rules"


// Room for the multipart boundary and the part headers around the file.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024
const MAX_REQUEST_BYTES = MAX_ATTACHMENT_BYTES + MULTIPART_OVERHEAD_BYTES

const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."
const NOT_FOUND_ERROR = "Sayfa bulunamadı."
const TRUNCATED_ERROR = "Dosya sunucuya eksik ulaştı. Tekrar dene."

type RouteParams = { params: Promise<{ documentId: string }> }

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status })

/** The Content-Length the client declared, or null when it sent none. */
function declaredLength(request: Request): number | null {
  const header = request.headers.get("content-length")
  return header !== null && /^\d+$/.test(header) ? Number(header) : null
}

type FormResult =
  | { ok: true; form: FormData }
  | { ok: false; reason: "too-large" | "truncated" | "aborted" | "invalid" }

/**
 * Reads the multipart body, but never more than MAX_REQUEST_BYTES of it,
 * whatever Content-Length says (it may be missing or false). Reading stops
 * as soon as the limit is passed.
 *
 * A body that ends early is told apart by how it ends: a client that went
 * away (cancelled upload, closed tab) breaks the stream, while a body cut
 * short in front of the route ends normally with fewer bytes than declared.
 */
async function readForm(request: Request): Promise<FormResult> {
  const contentType = request.headers.get("content-type") ?? ""
  if (!/^multipart\/form-data;/i.test(contentType) || !request.body) {
    return { ok: false, reason: "invalid" }
  }

  let received = 0
  let tooLarge = false
  // Set when the body reached its end; a broken stream never gets there.
  let ended = false
  const limited = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength
        if (received > MAX_REQUEST_BYTES) {
          tooLarge = true
          controller.error(new Error("Attachment request body is too large."))
          return
        }
        controller.enqueue(chunk)
      },
      flush() {
        ended = true
      },
    })
  )

  let form: FormData | null = null
  try {
    form = await new Response(limited, {
      headers: { "Content-Type": contentType },
    }).formData()
  } catch {
    form = null
  }

  if (tooLarge) return { ok: false, reason: "too-large" }
  // The client went away mid-upload: nothing to report, nobody to answer.
  if (request.signal.aborted || (!form && !ended)) return { ok: false, reason: "aborted" }
  // Less than announced, yet the body ended normally: something in front of
  // the route cut it short.
  const declared = declaredLength(request)
  if (declared !== null && received < declared) {
    console.error(
      `Attachment upload body was cut short (${received} of ${declared} bytes). ` +
        "When src/proxy.ts runs for this route, raise experimental.proxyClientMaxBodySize " +
        "or exclude the route from the proxy matcher."
    )
    return { ok: false, reason: "truncated" }
  }
  if (!form) return { ok: false, reason: "invalid" }
  return { ok: true, form }
}

// POST /api/documents/[documentId]/attachments
// Multipart body with one field "file". Stores the file for the page and
// returns its record; the editor block points at the returned url.
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) return fail(SESSION_ERROR, 401)

    // A multipart form can be posted from anywhere, and the SameSite=Lax
    // cookie still rides along from a sibling subdomain. Only this app's own
    // pages may attach files (see request-origin.ts).
    if (!isSameOriginRequest(request.headers)) return fail("Geçersiz istek.", 403)

    const { documentId } = await params
    // The id becomes a directory name; anything but a plain id is no page.
    if (!isSafeId(documentId)) return fail(NOT_FOUND_ERROR, 404)

    const declared = declaredLength(request)
    if (declared !== null && declared > MAX_REQUEST_BYTES) {
      return fail(ATTACHMENT_ERRORS.tooLarge, 413)
    }

    // Who may attach: anyone who may edit the page. A missing page and a page
    // the user cannot see get the same answer.
    const access = await getAccessInfo(documentId, user.id)
    if (!access) return fail(NOT_FOUND_ERROR, 404)
    if (access.role === "VIEWER") {
      return fail("Bu sayfayı düzenleme yetkin yok.", 403)
    }
    if (access.isArchived || access.archivedAncestors.length > 0) {
      return fail("Çöp kutusundaki bir sayfaya dosya eklenemez.", 409)
    }

    const body = await readForm(request)
    if (!body.ok) {
      if (body.reason === "too-large") return fail(ATTACHMENT_ERRORS.tooLarge, 413)
      if (body.reason === "truncated") return fail(TRUNCATED_ERROR, 413)
      // "aborted" and "invalid": a cancelled upload gets the same answer,
      // which nobody reads.
      return fail("Geçersiz istek.", 400)
    }

    const file = body.form.get("file")
    if (!file || typeof file === "string") {
      return fail("Yüklenecek dosya seçilmedi.", 400)
    }

    // The type comes from the cleaned name and is then confirmed by the
    // bytes. The type the browser reported (file.type) is never used.
    const name = sanitizeAttachmentName(file.name)
    const type = attachmentTypeForName(name)
    if (!type) return fail(ATTACHMENT_ERRORS.type, 400)
    if (file.size === 0) return fail(ATTACHMENT_ERRORS.empty, 400)
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return fail(ATTACHMENT_ERRORS.tooLarge, 413)
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    const contentError = checkAttachmentContent(type, bytes)
    if (contentError) return fail(contentError, 400)

    // The stored name is generated here; nothing from the client reaches
    // the path except the page id checked above.
    const storedName = `${randomUUID()}.${type.ext}`
    const root = resolve(UPLOAD_DIR)
    const dir = resolve(root, "attachments", documentId)
    const filePath = resolve(dir, storedName)
    if (!filePath.startsWith(root + sep)) {
      console.error("Attachment path left the upload directory:", filePath)
      return fail("Geçersiz istek.", 400)
    }

    await mkdir(dir, { recursive: true })
    try {
      // "wx": never overwrite an existing file.
      await writeFile(filePath, bytes, { flag: "wx" })
    } catch (error) {
      // A partly written file is ours to remove; an existing one is not.
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        await removeFile(filePath)
      }
      throw error
    }

    let attachment
    try {
      attachment = await prisma.attachment.create({
        data: {
          documentId,
          userId: user.id,
          name,
          mimeType: type.mimeType,
          size: bytes.byteLength,
          storedName,
        },
        select: { id: true, name: true, mimeType: true, size: true },
      })
    } catch (error) {
      await removeFile(filePath)
      // The page was deleted for good while the file was uploading.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        return fail(NOT_FOUND_ERROR, 404)
      }
      throw error
    }

    return NextResponse.json(
      { ...attachment, url: attachmentUrl(attachment.id) },
      { status: 201 }
    )
  } catch (error) {
    console.error("Attachment upload error:", error)
    return fail("Dosya yüklenirken bir hata oluştu.", 500)
  }
}

/** Removes a file written for an upload that did not complete. */
async function removeFile(filePath: string): Promise<void> {
  try {
    await unlink(filePath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Failed to remove an unused attachment file:", filePath, error)
    }
  }
}
