// Rules for file attachments ("Dosya Eki"): which files may be attached, how
// their content is verified, how their names are cleaned and how sizes are
// shown. Pure functions, shared by the upload route, the download route and
// the editor block.
//
// The type of a file is decided by the extension of its name and then
// confirmed by its first bytes. The MIME type the browser reports is never
// used: it comes from the client and can say anything.

/** Largest file that can be attached: 25 MB. */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024

/** Groups of types that share an icon in the editor. */
export type AttachmentKind =
  | "pdf"
  | "document"
  | "spreadsheet"
  | "presentation"
  | "text"
  | "data"
  | "archive"
  | "image"

type Signature = "pdf" | "zip" | "ole" | "text" | "jpeg" | "png" | "gif" | "webp"

export interface AttachmentType {
  /** Extension of the stored file, lower case, without the dot. */
  readonly ext: string
  /** Extensions accepted in the name of an uploaded file. */
  readonly extensions: readonly string[]
  /** The type stored with the attachment and used for downloads. */
  readonly mimeType: string
  /** Name of the type shown to the user. */
  readonly label: string
  readonly kind: AttachmentKind
  readonly signature: Signature
}

const type = (
  ext: string,
  mimeType: string,
  label: string,
  kind: AttachmentKind,
  signature: Signature,
  extensions: readonly string[] = [ext]
): AttachmentType => ({ ext, extensions, mimeType, label, kind, signature })

/** Every type that can be attached. Anything else is refused. */
export const ATTACHMENT_TYPES: readonly AttachmentType[] = [
  type("pdf", "application/pdf", "PDF", "pdf", "pdf"),
  type(
    "docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "Word Belgesi",
    "document",
    "zip"
  ),
  type(
    "xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Excel Tablosu",
    "spreadsheet",
    "zip"
  ),
  type(
    "pptx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "PowerPoint Sunusu",
    "presentation",
    "zip"
  ),
  type("doc", "application/msword", "Word Belgesi", "document", "ole"),
  type("xls", "application/vnd.ms-excel", "Excel Tablosu", "spreadsheet", "ole"),
  type("ppt", "application/vnd.ms-powerpoint", "PowerPoint Sunusu", "presentation", "ole"),
  type("odt", "application/vnd.oasis.opendocument.text", "OpenDocument Metni", "document", "zip"),
  type(
    "ods",
    "application/vnd.oasis.opendocument.spreadsheet",
    "OpenDocument Tablosu",
    "spreadsheet",
    "zip"
  ),
  type(
    "odp",
    "application/vnd.oasis.opendocument.presentation",
    "OpenDocument Sunusu",
    "presentation",
    "zip"
  ),
  type("txt", "text/plain", "Metin Dosyası", "text", "text"),
  type("md", "text/markdown", "Markdown Dosyası", "text", "text"),
  type("csv", "text/csv", "CSV Dosyası", "spreadsheet", "text"),
  type("json", "application/json", "JSON Dosyası", "data", "text"),
  type("zip", "application/zip", "ZIP Arşivi", "archive", "zip"),
  type("jpg", "image/jpeg", "JPEG Görseli", "image", "jpeg", ["jpg", "jpeg"]),
  type("png", "image/png", "PNG Görseli", "image", "png"),
  type("gif", "image/gif", "GIF Görseli", "image", "gif"),
  type("webp", "image/webp", "WebP Görseli", "image", "webp"),
]

/** The `accept` value of the file chooser: every allowed extension. */
export const ATTACHMENT_ACCEPT = ATTACHMENT_TYPES.flatMap((t) =>
  t.extensions.map((ext) => `.${ext}`)
).join(",")

/** Sentences shown when a file cannot be attached. */
export const ATTACHMENT_ERRORS = {
  type: "Bu dosya türü eklenemez. PDF, Office ve OpenDocument belgeleri, metin, CSV, JSON, ZIP ve görsel dosyaları ekleyebilirsin.",
  tooLarge: "Dosya boyutu 25 MB'tan büyük olamaz.",
  empty: "Boş bir dosya eklenemez.",
  content: "Dosyanın içeriği uzantısıyla uyuşmuyor.",
} as const

/** Lower-case extension after the last dot, or "" when there is none. */
function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase()
}

/** The allowed type the file name's extension stands for, or null. */
export function attachmentTypeForName(name: string): AttachmentType | null {
  const ext = extensionOf(name)
  if (!ext) return null
  return ATTACHMENT_TYPES.find((t) => t.extensions.includes(ext)) ?? null
}

/** The allowed type with this MIME type, or null (stored or foreign values). */
export function attachmentTypeForMime(mimeType: unknown): AttachmentType | null {
  if (typeof mimeType !== "string") return null
  return ATTACHMENT_TYPES.find((t) => t.mimeType === mimeType) ?? null
}

/**
 * The sentence to show when a file cannot be attached judging by its name
 * and size, or null. The content is checked separately on the server.
 */
export function validateAttachmentFile(file: { name: string; size: number }): string | null {
  if (!attachmentTypeForName(sanitizeAttachmentName(file.name))) return ATTACHMENT_ERRORS.type
  if (file.size <= 0) return ATTACHMENT_ERRORS.empty
  if (file.size > MAX_ATTACHMENT_BYTES) return ATTACHMENT_ERRORS.tooLarge
  return null
}

// --- Content signatures -----------------------------------------------------

const startsWith = (bytes: Uint8Array, prefix: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + prefix.length && prefix.every((b, i) => bytes[offset + i] === b)

const ascii = (text: string): number[] => Array.from(text, (c) => c.charCodeAt(0))

const PDF_MAGIC = ascii("%PDF-")
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const JPEG_MAGIC = [0xff, 0xd8, 0xff]
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const GIF87_MAGIC = ascii("GIF87a")
const GIF89_MAGIC = ascii("GIF89a")
const RIFF_MAGIC = ascii("RIFF")
const WEBP_MAGIC = ascii("WEBP")

/** Valid UTF-8 without NUL bytes: what a text, CSV, Markdown or JSON file is. */
function isPlainText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

function matchesSignature(signature: Signature, bytes: Uint8Array): boolean {
  switch (signature) {
    case "pdf":
      return startsWith(bytes, PDF_MAGIC)
    case "zip":
      return startsWith(bytes, ZIP_MAGIC)
    case "ole":
      return startsWith(bytes, OLE_MAGIC)
    case "jpeg":
      return startsWith(bytes, JPEG_MAGIC)
    case "png":
      return startsWith(bytes, PNG_MAGIC)
    case "gif":
      return startsWith(bytes, GIF87_MAGIC) || startsWith(bytes, GIF89_MAGIC)
    case "webp":
      return startsWith(bytes, RIFF_MAGIC) && startsWith(bytes, WEBP_MAGIC, 8)
    case "text":
      return isPlainText(bytes)
  }
}

/**
 * Checks that the bytes of a file are what its type says. Returns the
 * sentence to show when they are not, or null.
 */
export function checkAttachmentContent(type: AttachmentType, bytes: Uint8Array): string | null {
  if (bytes.length === 0) return ATTACHMENT_ERRORS.empty
  return matchesSignature(type.signature, bytes) ? null : ATTACHMENT_ERRORS.content
}

// --- Names ------------------------------------------------------------------

const MAX_NAME_LENGTH = 200
// Longer "extensions" are part of the name, not something to keep.
const MAX_KEPT_EXTENSION = 10
// Input beyond this is never needed to build a 200 character name.
const MAX_INPUT_LENGTH = 4096
const FALLBACK_NAME = "Dosya"

/**
 * A file name that is safe to store, show and send as a download name:
 * directory parts are dropped, letters are composed (macOS writes "ş" as two
 * characters), control, direction and invisible format characters are
 * removed, runs of spaces become one, dots and spaces at the ends are trimmed
 * and the length is limited without losing the extension. Turkish letters
 * and other text stay as they are.
 */
export function sanitizeAttachmentName(raw: unknown): string {
  if (typeof raw !== "string") return FALLBACK_NAME

  const segments = raw.slice(0, MAX_INPUT_LENGTH).split(/[/\\]/).filter(Boolean)
  let name = (segments.at(-1) ?? "")
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu, "")
    .replace(/ {2,}/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")

  const chars = Array.from(name)
  if (chars.length > MAX_NAME_LENGTH) {
    const dot = name.lastIndexOf(".")
    const ext = dot > 0 ? Array.from(name.slice(dot)) : []
    const keep = ext.length > 1 && ext.length <= MAX_KEPT_EXTENSION + 1 ? ext : []
    const base = chars.slice(0, MAX_NAME_LENGTH - keep.length).join("").replace(/[\s.]+$/, "")
    name = base + keep.join("")
  }

  return name || FALLBACK_NAME
}

// Turkish letters without an ASCII decomposition.
const ASCII_LETTERS: Record<string, string> = { ı: "i", İ: "I", ğ: "g", Ğ: "G", ş: "s", Ş: "S" }

/** Printable ASCII version of a name for clients that ignore `filename*`. */
function asciiFallback(name: string): string {
  return name
    .replace(/[ıİğĞşŞ]/g, (c) => ASCII_LETTERS[c])
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\x20-\x7e]|["\\%]/g, "_")
}

/** RFC 5987 encoding: percent-encoded UTF-8 limited to `attr-char`. */
function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  )
}

/**
 * Content-Disposition value that makes the browser download the file under
 * its name. The name is cleaned again here, so the header can never carry a
 * line break, a quote that ends the parameter or an unencodable character.
 */
export function attachmentContentDisposition(name: string): string {
  const clean = sanitizeAttachmentName(name)
  return `attachment; filename="${asciiFallback(clean)}"; filename*=UTF-8''${encodeRfc5987(clean)}`
}

// --- Sizes ------------------------------------------------------------------

const SIZE_UNITS = ["KB", "MB", "GB", "TB"]

/**
 * A size the way people read it, with the Turkish decimal comma:
 * "512 bayt", "1,5 KB", "2,4 MB", "120 KB". One decimal below 100.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 bayt"
  if (bytes < 1024) return `${Math.round(bytes)} bayt`

  let value = bytes / 1024
  let unit = 0
  for (;;) {
    const decimals = value < 100 ? 1 : 0
    const rounded = Number(value.toFixed(decimals))
    if (rounded >= 1024 && unit < SIZE_UNITS.length - 1) {
      value /= 1024
      unit++
      continue
    }
    const text = rounded.toFixed(decimals).replace(/\.0$/, "").replace(".", ",")
    return `${text} ${SIZE_UNITS[unit]}`
  }
}

// --- Ids and paths ----------------------------------------------------------

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/
const STORED_NAME = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(?:${ATTACHMENT_TYPES.map((t) => t.ext).join("|")})$`
)

/**
 * True for a database id that can be used as one path segment or URL
 * segment as it is: letters, digits, "_" and "-" only.
 */
export function isSafeId(value: unknown): value is string {
  return typeof value === "string" && SAFE_ID.test(value)
}

/** True for a stored file name the upload route creates ("<uuid>.<ext>"). */
export function isStoredAttachmentName(value: unknown): value is string {
  return typeof value === "string" && STORED_NAME.test(value)
}

/** Download address of an attachment, or null for an id that is not safe. */
export function attachmentUrl(attachmentId: unknown): string | null {
  return isSafeId(attachmentId) ? `/api/attachments/${attachmentId}` : null
}
