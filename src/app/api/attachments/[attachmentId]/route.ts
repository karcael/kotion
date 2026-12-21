import { UPLOAD_DIR } from "@/lib/upload-dir"
import { NextResponse } from "next/server"
import { createReadStream } from "fs"
import { lstat, unlink } from "fs/promises"
import { resolve, sep } from "path"
import { Readable } from "stream"
import { Prisma } from "@prisma/client"
import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { prisma } from "@/lib/prisma"
import { isSameOriginRequest } from "@/lib/request-origin"
import {
  attachmentContentDisposition,
  attachmentTypeForMime,
  isSafeId,
  isStoredAttachmentName,
} from "@/lib/attachment-rules"


// One answer for a missing attachment, a missing file and an attachment on a
// page the user cannot read, so the response never reveals which it was.
const NOT_FOUND_ERROR = "Dosya bulunamadı."
const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."

type RouteParams = { params: Promise<{ attachmentId: string }> }

const notFound = () =>
  NextResponse.json({ error: NOT_FOUND_ERROR }, { status: 404 })

/**
 * Where the attachment's file lives, or null when the stored values could
 * not have come from the upload route. The path is built from database
 * values only; they are checked all the same.
 */
function storedFilePath(attachment: { documentId: string; storedName: string }): string | null {
  if (!isSafeId(attachment.documentId) || !isStoredAttachmentName(attachment.storedName)) {
    return null
  }
  const root = resolve(UPLOAD_DIR)
  const filePath = resolve(root, "attachments", attachment.documentId, attachment.storedName)
  return filePath.startsWith(root + sep) ? filePath : null
}

// GET /api/attachments/[attachmentId]
// Sends the file as a download to anyone who may read the attachment's page.
export async function GET(_request: Request, { params }: RouteParams) {
  return serveAttachment(params, true)
}

// HEAD /api/attachments/[attachmentId]
// The same checks and headers without the body. Defined so that Next does not
// answer HEAD through GET, which would open a file stream nobody reads.
export async function HEAD(_request: Request, { params }: RouteParams) {
  return serveAttachment(params, false)
}

async function serveAttachment(
  params: RouteParams["params"],
  withBody: boolean
): Promise<Response> {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    const { attachmentId } = await params
    if (!isSafeId(attachmentId)) return notFound()

    const attachment = await prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: { documentId: true, name: true, mimeType: true, storedName: true },
    })
    if (!attachment) return notFound()

    // Access follows the page the file was attached to, whichever page the
    // block that links to it sits on.
    const access = await getAccessInfo(attachment.documentId, user.id)
    if (!access) return notFound()

    const filePath = storedFilePath(attachment)
    if (!filePath) {
      console.error("Attachment record holds an unexpected path:", attachmentId)
      return notFound()
    }

    let fileStat
    try {
      // lstat: a symbolic link is not a stored file and is not followed.
      fileStat = await lstat(filePath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        console.error("Attachment file is missing:", attachmentId)
        return notFound()
      }
      throw error
    }
    if (!fileStat.isFile()) {
      console.error("Attachment path is not a regular file:", attachmentId)
      return notFound()
    }

    // Images and PDFs keep their verified type; everything else is opaque
    // bytes. All of them are downloads, never shown inside the app.
    const type = attachmentTypeForMime(attachment.mimeType)
    const contentType =
      type && (type.kind === "image" || type.kind === "pdf")
        ? type.mimeType
        : "application/octet-stream"

    const headers = {
      "Content-Type": contentType,
      "Content-Length": String(fileStat.size),
      "Content-Disposition": attachmentContentDisposition(attachment.name),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    }
    if (!withBody) return new Response(null, { headers })

    // Streamed, so a large file is never held in memory as a whole.
    const stream = Readable.toWeb(
      createReadStream(/* turbopackIgnore: true */ filePath)
    ) as unknown as ReadableStream<Uint8Array>
    return new Response(stream, { headers })
  } catch (error) {
    console.error("Attachment download error:", error)
    return NextResponse.json(
      { error: "Dosya indirilirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

// DELETE /api/attachments/[attachmentId]
// Deletes the attachment for everyone: its record, then its file. Anyone who
// may edit the page the file was attached to may delete it. Blocks that still
// point at it (copies on other pages) then find nothing.
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getSession()
    if (!user) return NextResponse.json({ error: SESSION_ERROR }, { status: 401 })

    // Same rule as the upload: only this app's own pages (see request-origin.ts).
    if (!isSameOriginRequest(request.headers)) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 403 })
    }

    const { attachmentId } = await params
    if (!isSafeId(attachmentId)) return notFound()

    const attachment = await prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: { documentId: true, storedName: true },
    })
    if (!attachment) return notFound()

    // Unknown and unreadable look the same, as in GET; a reader who cannot
    // edit is told so.
    const access = await getAccessInfo(attachment.documentId, user.id)
    if (!access) return notFound()
    if (access.role === "VIEWER") {
      return NextResponse.json(
        { error: "Bu sayfayı düzenleme yetkin yok." },
        { status: 403 }
      )
    }

    try {
      await prisma.attachment.delete({ where: { id: attachmentId } })
    } catch (error) {
      // Deleted by someone else meanwhile.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        return notFound()
      }
      throw error
    }

    // The record is gone, so the file can no longer be downloaded whatever
    // happens below; a file left behind is only disk space and is logged.
    const filePath = storedFilePath(attachment)
    if (!filePath) {
      console.error("Attachment record held an unexpected path; file not removed:", attachmentId)
    } else {
      try {
        await unlink(filePath)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          console.error("Failed to remove a deleted attachment's file:", attachmentId, error)
        }
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Attachment delete error:", error)
    return NextResponse.json(
      { error: "Dosya silinirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
