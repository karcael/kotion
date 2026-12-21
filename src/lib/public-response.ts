// Responses of the public routes (/api/public/...): the shared headers, the
// one "not found" answer and the file responses. Server only.

import { createReadStream } from "fs"
import { lstat, open } from "fs/promises"
import { resolve, sep } from "path"
import { Readable } from "stream"
import { NextResponse } from "next/server"
import {
  attachmentContentDisposition,
  attachmentTypeForMime,
  isSafeId,
  isStoredAttachmentName,
} from "./attachment-rules"
import { isInsideDirectory } from "./path-inside"
import { UPLOAD_DIR } from "./upload-dir"

/**
 * Sent with every public answer. Nothing public is cached (a switched-off
 * link must stop working at once), indexed or given a referrer. next.config.ts
 * sets the same headers for /p/ and /api/public/; these make each route
 * correct on its own.
 */
export const PUBLIC_HEADERS: Readonly<Record<string, string>> = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
}

/**
 * The one answer for a malformed, unknown or switched-off token, a page in
 * the trash, and a file or attachment the page does not show. The same body
 * everywhere, so no answer tells which case it was.
 */
export function publicNotFound(): NextResponse {
  return NextResponse.json({ error: "Bulunamadı." }, { status: 404, headers: PUBLIC_HEADERS })
}

export function publicTooManyRequests(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: "Çok fazla istek gönderildi. Biraz sonra tekrar dene." },
    {
      status: 429,
      headers: { ...PUBLIC_HEADERS, "Retry-After": String(Math.max(1, retryAfterSeconds)) },
    }
  )
}

export function publicServerError(): NextResponse {
  return NextResponse.json(
    { error: "Beklenmeyen bir hata oluştu." },
    { status: 500, headers: PUBLIC_HEADERS }
  )
}

// Same types as /api/files; anything else is served as opaque bytes.
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
}

const isMissing = (error: unknown) => {
  const code = (error as NodeJS.ErrnoException | null)?.code
  return code === "ENOENT" || code === "ENOTDIR"
}

/**
 * Sends an uploaded file, given by its path relative to the upload
 * directory, or null when it must not or cannot be sent. The path comes
 * from the page's own references (buildPublicDocument), and the checks of
 * /api/files apply all the same: it must stay inside the upload directory
 * (also after links are followed) and never reach the attachment folder,
 * whose files are only served with their page's access check.
 */
export async function uploadedFileResponse(relativePath: string): Promise<Response | null> {
  const uploadRoot = resolve(/* turbopackIgnore: true */ UPLOAD_DIR)
  const filePath = resolve(/* turbopackIgnore: true */ uploadRoot, ...relativePath.split("/"))
  if (!filePath.startsWith(uploadRoot + sep)) return null

  const attachmentsDir = resolve(/* turbopackIgnore: true */ uploadRoot, "attachments")
  const attachmentsLower = attachmentsDir.toLowerCase()
  const lowered = filePath.toLowerCase()
  if (lowered === attachmentsLower || lowered.startsWith(attachmentsLower + sep)) return null

  try {
    if (!(await isInsideDirectory(filePath, uploadRoot))) return null
    if (await isInsideDirectory(filePath, attachmentsDir)) return null
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }

  // The size and the bytes come from the same open file, which is streamed
  // and closed when the stream ends or is cancelled.
  let handle
  try {
    handle = await open(/* turbopackIgnore: true */ filePath, "r")
  } catch (error) {
    if (isMissing(error) || (error as NodeJS.ErrnoException | null)?.code === "EISDIR") return null
    throw error
  }
  try {
    const fileStat = await handle.stat()
    if (!fileStat.isFile()) {
      await handle.close()
      return null
    }

    const ext = filePath.split(".").pop()?.toLowerCase() ?? ""
    const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream"
    const headers: Record<string, string> = {
      ...PUBLIC_HEADERS,
      "Content-Type": contentType,
      "Content-Length": String(fileStat.size),
    }
    // SVG can carry scripts: a download, never shown inline.
    if (contentType === "image/svg+xml" || contentType === "application/octet-stream") {
      headers["Content-Disposition"] = "attachment"
    }
    const stream = Readable.toWeb(handle.createReadStream()) as unknown as ReadableStream<Uint8Array>
    return new Response(stream, { headers })
  } catch (error) {
    await handle.close().catch(() => {})
    throw error
  }
}

export interface StoredAttachment {
  id: string
  documentId: string
  name: string
  mimeType: string
  storedName: string
}

/**
 * Sends an attachment as a download, or null when its file is missing or
 * its stored values are not what the upload route writes. Same rules as
 * /api/attachments/<id>: the path is built from database values that are
 * checked again, a link is never followed, the body is streamed.
 */
export async function attachmentFileResponse(
  attachment: StoredAttachment,
  withBody: boolean
): Promise<Response | null> {
  if (!isSafeId(attachment.documentId) || !isStoredAttachmentName(attachment.storedName)) {
    return null
  }
  const root = resolve(/* turbopackIgnore: true */ UPLOAD_DIR)
  const filePath = resolve(/* turbopackIgnore: true */ root, "attachments", attachment.documentId, attachment.storedName)
  if (!filePath.startsWith(root + sep)) return null

  let fileStat
  try {
    // lstat: a symbolic link is not a stored file and is not followed.
    fileStat = await lstat(/* turbopackIgnore: true */ filePath)
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
  if (!fileStat.isFile()) return null

  const type = attachmentTypeForMime(attachment.mimeType)
  const contentType =
    type && (type.kind === "image" || type.kind === "pdf") ? type.mimeType : "application/octet-stream"

  const headers = {
    ...PUBLIC_HEADERS,
    "Content-Type": contentType,
    "Content-Length": String(fileStat.size),
    "Content-Disposition": attachmentContentDisposition(attachment.name),
  }
  if (!withBody) return new Response(null, { headers })

  const stream = Readable.toWeb(
    createReadStream(/* turbopackIgnore: true */ filePath)
  ) as unknown as ReadableStream<Uint8Array>
  return new Response(stream, { headers })
}
