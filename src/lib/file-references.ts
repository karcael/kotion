// Which uploaded files a page refers to.
//
// Uploads are served at /api/files/<userId>/<name> (src/app/api/upload and
// src/app/api/files). This module turns any stored value (page content, icon,
// cover) into the set of upload paths it mentions, relative to the upload
// directory, e.g. "u1/0f3c.png".
//
// Every string in the value is scanned, not only known attributes, so an
// image, a link, a pasted address in the text or a node added later are all
// covered. Over-reporting a reference is harmless; missing one would mark a
// file in use as unused.
//
// File attachments (the "Dosya Eki" block) are not referenced by address:
// they live at attachments/<documentId>/<storedName> and are in use as long
// as their Attachment row exists. attachmentFilePath() turns a row into that
// path. Rows are deleted with their page, which is when the file becomes an
// orphan.
//
// scripts/orphan-files.cjs carries a copy of this logic (it runs under plain
// node in the production image, where this TypeScript source does not
// exist). This file is the source of truth; file-references.test.ts runs the
// same cases against both copies.

// "api/files/<path>" inside free text, after a non-word character or at the
// start. The path ends at whitespace, quotes, brackets, "?" or "#".
const FILE_URL_IN_TEXT = /(?:^|[^A-Za-z0-9_-])api\/files\/([^\s"'`<>()[\]{}\\?#]+)/g

// A string that is a single address of an uploaded file, absolute or
// relative. Its path may hold spaces: before v1.4.1 the extension came from
// the uploaded file's name.
const WHOLE_FILE_URL = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/\s]*)?(?:\.{1,2}\/)*\/?api\/files\/([^?#"'<>]+)(?:[?#].*)?$/i

// Punctuation that ends a sentence rather than a file name.
const TRAILING_PUNCTUATION = /[.,;:!]+$/

// Folder of the attachment files inside the upload directory.
const ATTACHMENT_DIR = "attachments"

// One plain path segment: no separator, and no leading dot (so never "." or
// "..").
const PLAIN_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/

/**
 * Path of an attachment's file relative to the upload directory, from its
 * database row: "attachments/<documentId>/<storedName>". Returns null when
 * either value is not one plain path segment, so a row can never mark a
 * file outside the attachment folder as in use.
 */
export function attachmentFilePath(documentId: unknown, storedName: unknown): string | null {
  if (typeof documentId !== "string" || typeof storedName !== "string") return null
  if (!PLAIN_SEGMENT.test(documentId) || !PLAIN_SEGMENT.test(storedName)) return null
  return `${ATTACHMENT_DIR}/${documentId}/${storedName}`
}

/**
 * Adds every uploaded file `value` refers to into `into` and returns it.
 * `value` may be any JSON value; non-string leaves are ignored.
 */
export function collectFileReferences(
  value: unknown,
  into: Set<string> = new Set()
): Set<string> {
  const stack: unknown[] = [value]
  while (stack.length > 0) {
    const item = stack.pop()
    if (typeof item === "string") {
      addReferencesInText(item, into)
    } else if (Array.isArray(item)) {
      for (const child of item) stack.push(child)
    } else if (item !== null && typeof item === "object") {
      for (const child of Object.values(item)) stack.push(child)
    }
  }
  return into
}

/**
 * The upload path of a value that is, as a whole, the address of one
 * uploaded file (absolute or relative, e.g. an image source), relative to
 * the upload directory: "u1/0f3c.png". Null for anything else, including
 * text that only mentions such an address. Used by the public page, which
 * rewrites these addresses and serves exactly the files they name.
 */
export function uploadPathOfUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.includes("api/files/")) return null
  const whole = WHOLE_FILE_URL.exec(value.trim())
  return whole ? normalizeUploadPath(whole[1]) : null
}

function addReferencesInText(text: string, into: Set<string>): void {
  if (!text.includes("api/files/")) return

  for (const match of text.matchAll(FILE_URL_IN_TEXT)) {
    const path = normalizeUploadPath(match[1].replace(TRAILING_PUNCTUATION, ""))
    if (path) into.add(path)
  }

  const whole = WHOLE_FILE_URL.exec(text.trim())
  if (whole) {
    const path = normalizeUploadPath(whole[1])
    if (path) into.add(path)
  }
}

/**
 * Decodes and resolves the path after /api/files/ the way the file route
 * does: each segment is URL-decoded, "." and ".." are resolved. Returns null
 * when nothing is left or the path would leave the upload directory.
 */
function normalizeUploadPath(raw: string): string | null {
  const parts: string[] = []
  for (const segment of raw.split("/")) {
    for (const part of decodeSegment(segment).split("/")) {
      if (part === "" || part === ".") continue
      if (part === "..") {
        if (parts.length === 0) return null
        parts.pop()
        continue
      }
      parts.push(part)
    }
  }
  return parts.length > 0 ? parts.join("/") : null
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    // Not valid percent-encoding; keep the segment as written.
    return segment
  }
}
