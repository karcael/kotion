import { NextResponse } from "next/server"
import { readFile, stat } from "fs/promises"
import { join, resolve, sep } from "path"
import { getSession } from "@/lib/auth"
import { isInsideDirectory } from "@/lib/path-inside"
import { UPLOAD_DIR } from "@/lib/upload-dir"


const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    // Uploaded files are private; require a valid session before serving them.
    if (!(await getSession())) {
      return NextResponse.json(
        { error: "Oturum bulunamadı. Lütfen tekrar giriş yap." },
        { status: 401 }
      )
    }

    const { path } = await params
    const uploadRoot = resolve(UPLOAD_DIR)
    const filePath = resolve(join(UPLOAD_DIR, ...path))

    // Prevent path traversal; include the separator so sibling dirs sharing the
    // prefix (e.g. uploads-evil) do not pass the check.
    if (filePath !== uploadRoot && !filePath.startsWith(uploadRoot + sep)) {
      return NextResponse.json(
        { error: "Erişim reddedildi." },
        { status: 403 }
      )
    }

    // Attachments are served by /api/attachments/<id>, which checks page
    // access. The quick check compares the spelling without case; the real
    // one compares the folders on disk, because a case-insensitive file
    // system also finds the folder under other spellings ("attachmentſ")
    // and a link could lead into it.
    const attachmentsDir = resolve(UPLOAD_DIR, "attachments")
    const attachmentsRoot = attachmentsDir.toLowerCase()
    const lowered = filePath.toLowerCase()
    if (
      lowered === attachmentsRoot ||
      lowered.startsWith(attachmentsRoot + sep) ||
      (await isInsideDirectory(filePath, attachmentsDir))
    ) {
      return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 })
    }

    const fileStat = await stat(filePath)
    if (!fileStat.isFile()) {
      return NextResponse.json(
        { error: "Dosya bulunamadı." },
        { status: 404 }
      )
    }

    const buffer = await readFile(filePath)
    const ext = filePath.split(".").pop()?.toLowerCase()
    const contentType = CONTENT_TYPES[ext || ""] || "application/octet-stream"

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    }
    // SVG files can embed scripts; serve them as a download instead of inline so
    // they cannot execute in the app origin.
    if (contentType === "image/svg+xml") {
      headers["Content-Disposition"] = "attachment"
    }

    return new NextResponse(new Uint8Array(buffer), { headers })
  } catch {
    return NextResponse.json(
      { error: "Dosya bulunamadı." },
      { status: 404 }
    )
  }
}
