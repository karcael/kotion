// Herkese Açık Bağlantı: a page that anyone with its link can read without
// signing in, at /p/<token>. Pure functions shared by the owner's API, the
// public routes, the public page, the proxy and the editor's attachment
// block, so this module must stay free of server-only imports.
//
// What leaves the server for a public page is decided here
// (buildPublicDocument): an allow list of node types, marks and attributes,
// with every reference to another page, to a person or to a private file
// replaced or removed. See architecture.md, "Public Links".

import { isSafeId } from "./attachment-rules"
import { uploadPathOfUrl } from "./file-references"
import { UNTITLED } from "./page-title"

// ---------------------------------------------------------------------------
// Tokens

/** Random bytes in a token: 256 bits, far beyond guessing. */
export const PUBLIC_TOKEN_BYTES = 32

// 32 bytes in base64url without padding are exactly 43 characters.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/**
 * A new token from a cryptographically secure source of random bytes
 * (`crypto.randomBytes` on the server). The source is passed in so this
 * module stays free of Node imports.
 */
export function generatePublicToken(randomBytes: (size: number) => Uint8Array): string {
  const bytes = randomBytes(PUBLIC_TOKEN_BYTES)
  if (bytes.length !== PUBLIC_TOKEN_BYTES) {
    throw new Error("Random source returned the wrong number of bytes.")
  }
  // base64url without padding; btoa exists in Node and in browsers.
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
}

/** True for a value shaped like a token generatePublicToken creates. */
export function isPublicTokenFormat(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value)
}

// ---------------------------------------------------------------------------
// Paths and addresses

/** Paths that are served without a session: the public page and its API. */
export function isPublicPath(pathname: string): boolean {
  return pathname.startsWith("/p/") || pathname.startsWith("/api/public/")
}

/** Path of the public page for a token. */
export function publicPagePath(token: string): string {
  return `/p/${token}`
}

// A plain file extension at the end of an upload path.
const FILE_EXTENSION = /\.([A-Za-z0-9]{1,10})$/

/**
 * Name of a file on the public page: its opaque key (public-file-key.ts) and,
 * when it has a plain one, the upload's extension in lower case. The
 * extension says nothing about the uploader and helps a visitor who saves
 * the file.
 */
export function publicFileName(key: string, uploadPath: string): string {
  const ext = FILE_EXTENSION.exec(uploadPath)
  return ext ? `${key}.${ext[1].toLowerCase()}` : key
}

/** Public address of a file the page shows, by its public file name. */
export function publicFileUrl(token: string, fileName: string): string {
  return `/api/public/${token}/files/${encodeURIComponent(fileName)}`
}

/** Public download address of an attachment, or null for an unsafe id. */
export function publicAttachmentUrl(token: string, attachmentId: unknown): string | null {
  return isSafeId(attachmentId) ? `/api/public/${token}/attachments/${attachmentId}` : null
}

/** The part of the Headers interface used here. */
export interface HeaderSource {
  get: (name: string) => string | null
}

// A Host value: a name or IPv4 address, or an IPv6 address in brackets, with
// an optional port. Same rule as request-origin.ts.
const HOST_HEADER = /^(?:[A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?$/

const firstValue = (header: string | null): string | null =>
  header === null ? null : header.split(",")[0]?.trim() || null

/** The host the request was sent to, as the browser saw it, or null. */
function requestHost(headers: HeaderSource): string | null {
  for (const value of [firstValue(headers.get("x-forwarded-host")), headers.get("host")]) {
    const host = value?.trim()
    if (host && HOST_HEADER.test(host)) return host
  }
  return null
}

/**
 * The origin the browser used, from the forwarded headers. The request URL
 * cannot be used: behind the standalone server it carries the internal bind
 * address. Null when the host header is missing or malformed.
 */
export function publicOrigin(headers: HeaderSource): string | null {
  const host = requestHost(headers)
  if (!host) return null
  const proto = firstValue(headers.get("x-forwarded-proto"))
  const scheme = proto === "http" || proto === "https" ? proto : "https"
  return `${scheme}://${host}`
}

/** Full address of the public page, or null when the origin is unknown. */
export function publicPageUrl(headers: HeaderSource, token: string): string | null {
  const origin = publicOrigin(headers)
  return origin ? `${origin}${publicPagePath(token)}` : null
}

const bareHostname = (hostname: string) => hostname.toLowerCase().replace(/\.$/, "")

/**
 * Host names (without port) the app is reached under for this request.
 * Links to them lead into the app and are removed from public pages.
 */
export function appHostnames(headers: HeaderSource): string[] {
  const names = new Set<string>()
  for (const value of [firstValue(headers.get("x-forwarded-host")), headers.get("host")]) {
    const host = value?.trim()
    if (!host || !HOST_HEADER.test(host)) continue
    try {
      names.add(bareHostname(new URL(`http://${host}`).hostname))
    } catch {
      // Not a host after all; nothing to add.
    }
  }
  return [...names]
}

// ---------------------------------------------------------------------------
// Content transformation

/** Shown instead of a page the public page does not include. */
export const PUBLIC_UNAVAILABLE_PAGE = "Erişilemeyen Sayfa"
/** Shown instead of a person's name. */
export const PUBLIC_PERSON_NAME = "Kişi"

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

/**
 * Checks one stored attribute value and returns it, or the attribute's
 * default when it has the wrong type or shape. Stored documents are written
 * by any editor of the page and may hold any JSON, so no value is copied
 * without its rule.
 */
export type AttrRule = (value: unknown) => Json

const text =
  (fallback: string | null = null): AttrRule =>
  (value) =>
    typeof value === "string" ? value : fallback

const flag =
  (fallback: boolean): AttrRule =>
  (value) =>
    typeof value === "boolean" ? value : fallback

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value)

const number =
  (fallback: number | null, valid: (n: number) => boolean = () => true): AttrRule =>
  (value) =>
    isFiniteNumber(value) && valid(value) ? value : fallback

// Longest list of widths kept (table cells, column blocks).
const MAX_WIDTH_LIST = 1000

/** A list of numbers that each pass `valid`, or null. */
const numberList =
  (valid: (n: number) => boolean): AttrRule =>
  (value) => {
    if (!Array.isArray(value) || value.length === 0 || value.length > MAX_WIDTH_LIST) return null
    const out: number[] = []
    // An index loop, so holes in the array count as wrong values.
    for (let i = 0; i < value.length; i++) {
      const item: unknown = value[i]
      if (!isFiniteNumber(item) || !valid(item)) return null
      out.push(item)
    }
    return out
  }

const positive = (n: number) => n > 0
const notNegative = (n: number) => n >= 0
const intBetween = (min: number, max: number) => (n: number) =>
  Number.isInteger(n) && n >= min && n <= max

// Table cells and header cells share their attributes.
const CELL_RULES: Readonly<Record<string, AttrRule>> = {
  colspan: number(1, intBetween(1, MAX_WIDTH_LIST)),
  rowspan: number(1, intBetween(1, MAX_WIDTH_LIST)),
  // Column widths in pixels. Zero marks a column without a set width (the
  // table plugin fills merged cells that way).
  colwidth: numberList(notNegative),
  textAlign: text("left"),
  verticalAlign: text("top"),
}

const LINKED_PAGE_RULES: Readonly<Record<string, AttrRule>> = {
  pageId: text(),
  title: text(UNTITLED),
  icon: text(),
}

/**
 * Node types that may appear on a public page, with a rule for each
 * attribute they may keep. Anything not listed is dropped, so a node or
 * attribute added to the editor later stays off public pages until it is
 * added here on purpose (public-link.test.ts compares this list, and each
 * rule's default, with the editor schema). Defaults are the schema's.
 */
export const PUBLIC_NODE_RULES: Readonly<Record<string, Readonly<Record<string, AttrRule>>>> = {
  doc: {},
  text: {},
  paragraph: {},
  heading: { level: number(1, intBetween(1, 6)) },
  blockquote: {},
  bulletList: {},
  orderedList: { start: number(1, Number.isInteger), type: text() },
  listItem: {},
  taskList: {},
  taskItem: { checked: flag(false) },
  codeBlock: { language: text() },
  horizontalRule: {},
  hardBreak: {},
  image: {
    src: text(),
    alt: text(),
    title: text(),
    // Percent of the column (image-layout.ts).
    width: number(null, positive),
    height: number(null, positive),
    align: text("center"),
    caption: text(),
  },
  // 2 to 4 columns (columns.ts).
  columns: { count: number(2, intBetween(2, 4)), widths: numberList(positive) },
  column: {},
  table: { layout: text("auto"), pinRow: flag(false), pinColumn: flag(false) },
  tableRow: { height: number(null, positive) },
  tableCell: CELL_RULES,
  tableHeader: CELL_RULES,
  callout: { tone: text("info") },
  details: { open: flag(true) },
  detailsSummary: {},
  detailsContent: {},
  // Built in buildPublicDocument: no page ids, no person ids.
  pageLink: LINKED_PAGE_RULES,
  subPage: LINKED_PAGE_RULES,
  pageMention: { pageId: text(), title: text("") },
  personMention: { userId: text(), name: text("") },
  attachment: {
    attachmentId: text(),
    name: text(""),
    mimeType: text("application/octet-stream"),
    size: number(null, notNegative),
  },
  linkCard: { url: text(), title: text(), description: text(), image: text(), site: text() },
  embed: { provider: text(), ref: text(), start: number(null, notNegative) },
  dateMention: { date: text() },
}

/**
 * Marks that may appear on a public page, with a rule for each attribute
 * they may keep. The link mark keeps neither `target`, `rel` nor `class`:
 * the editor's defaults (new tab, noopener noreferrer nofollow) apply.
 */
export const PUBLIC_MARK_RULES: Readonly<Record<string, Readonly<Record<string, AttrRule>>>> = {
  bold: {},
  italic: {},
  strike: {},
  code: {},
  underline: {},
  textStyle: { color: text() },
  highlight: { color: text() },
  link: { href: text(), title: text() },
}

const attrNames = (rules: Readonly<Record<string, Readonly<Record<string, AttrRule>>>>) =>
  Object.fromEntries(Object.entries(rules).map(([type, attrs]) => [type, Object.keys(attrs)]))

/** Attribute names per node type (PUBLIC_NODE_RULES). */
export const PUBLIC_NODE_ATTRS: Readonly<Record<string, readonly string[]>> =
  attrNames(PUBLIC_NODE_RULES)

/** Attribute names per mark (PUBLIC_MARK_RULES). */
export const PUBLIC_MARK_ATTRS: Readonly<Record<string, readonly string[]>> =
  attrNames(PUBLIC_MARK_RULES)

// Deeper nesting is dropped; real documents stay far below this, and a
// crafted document must not exhaust the stack.
const MAX_DEPTH = 200

// What a public page shows for a document that is not a doc node.
const EMPTY_DOC: Json = { type: "doc", content: [{ type: "paragraph" }] }

export interface PublicSource {
  title: string
  icon: string | null
  coverImage: string | null
  content: unknown
}

export interface PublicContext {
  token: string
  /** Host names of the app (appHostnames); addresses on them are removed. */
  appHosts: readonly string[]
  /**
   * Current title and icon of the pages that are direct, untrashed
   * children of this page. A page link or sub-page block shows its title
   * only when its page is listed here.
   */
  childPages: ReadonlyMap<string, { title: string; icon: string | null }>
  /** Ids of the attachments that belong to this page. */
  ownAttachments: ReadonlySet<string>
  /** Opaque key of an upload path under this token (public-file-key.ts). */
  fileKey: (uploadPath: string) => string
}

/** Exactly what a visitor of a public page receives. */
export interface PublicDocument {
  title: string
  icon: string | null
  coverImage: string | null
  content: unknown
}

export interface PublicBuild {
  document: PublicDocument
  /**
   * The files the document shows: public file name (publicFileName) to
   * upload path relative to the upload directory ("u1/a.png").
   */
  files: Map<string, string>
  /** Attachments whose blocks the document shows. */
  attachments: Set<string>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** Own enumerable property, never one inherited from Object.prototype. */
const own = (record: Record<string, unknown>, key: string): unknown =>
  Object.hasOwn(record, key) ? record[key] : undefined

const hasOwnKey = (table: Readonly<Record<string, unknown>>, key: string) =>
  Object.hasOwn(table, key)

// A lucide icon as the icon picker stores it: "lucide:<Name>[:#<hex>]".
const LUCIDE_ICON = /^lucide:[A-Za-z0-9]{1,64}(?::#[0-9A-Fa-f]{3,8})?$/
// An emoji or a few characters of text: short, and nothing that could make
// it an address or markup.
const TEXT_ICON = /^[^\s/\\:<>"'`\p{Cc}\p{Cf}][^/\\:<>"'`\p{Cc}]{0,31}$/u

/**
 * The icon of another page as a public page may show it: a lucide icon name
 * or a short text icon (emoji). A picture belongs to the other page and is
 * never shown, and anything else becomes no icon.
 */
function linkedPageIcon(icon: string | null): string | null {
  if (typeof icon !== "string") return null
  return LUCIDE_ICON.test(icon) || TEXT_ICON.test(icon) ? icon : null
}

/** Ids the transformation needs looked up: linked pages and attachments. */
export function publicReferences(content: unknown): { pages: string[]; attachments: string[] } {
  const pages = new Set<string>()
  const attachments = new Set<string>()
  const stack: { value: unknown; depth: number }[] = [{ value: content, depth: 0 }]
  while (stack.length > 0) {
    const { value, depth } = stack.pop()!
    if (!isRecord(value) || depth > MAX_DEPTH) continue
    const attrs = own(value, "attrs")
    if (isRecord(attrs)) {
      const type = own(value, "type")
      const pageId = own(attrs, "pageId")
      if ((type === "subPage" || type === "pageLink") && isSafeId(pageId)) pages.add(pageId)
      const attachmentId = own(attrs, "attachmentId")
      if (type === "attachment" && isSafeId(attachmentId)) attachments.add(attachmentId)
    }
    const children = own(value, "content")
    if (Array.isArray(children)) {
      for (const child of children) stack.push({ value: child, depth: depth + 1 })
    }
  }
  return { pages: [...pages], attachments: [...attachments] }
}

/**
 * Builds what a visitor of the public page receives from the stored page.
 *
 * - Only listed node types, marks and attributes are kept, each attribute
 *   checked by its rule; anything else in the stored JSON (unknown keys,
 *   nodes, marks, values of the wrong type) is dropped or reset. The root is
 *   always a doc node.
 * - Page links and sub-page blocks lose their page id and are never links.
 *   They show the current title of their page only while it is a direct,
 *   untrashed child of this page, otherwise "Erişilemeyen Sayfa"; the icon
 *   only when it is a lucide name or a short text icon, never a picture.
 *   Page mentions always read "Erişilemeyen Sayfa" (their stored title is
 *   dropped).
 * - Person mentions read "@Kişi"; the user id and the name are dropped.
 * - Files are served only from real file slots: an image's source, the
 *   cover, the page icon and a link's address. Those addresses are rewritten
 *   to opaque names under the token and listed in `files`; text that merely
 *   mentions an upload path (a caption, alt text, any other attribute) is
 *   kept as text and serves nothing.
 * - Addresses the visitor's browser loads by itself (image, cover, icon,
 *   link card picture) stay only when they are absolute http(s) addresses
 *   outside the app, or inline image data; every address into the app is
 *   removed, other public pages included. Clickable addresses (links, link
 *   cards) may also lead to another public page (/p/...).
 * - An attachment block keeps its id, name, type and size only when the
 *   attachment belongs to this page; otherwise it keeps nothing.
 */
export function buildPublicDocument(source: PublicSource, ctx: PublicContext): PublicBuild {
  const files = new Map<string, string>()
  const attachments = new Set<string>()

  /** The public address of an upload path; records the file as shown. */
  const servedFile = (uploadPath: string): string => {
    const name = publicFileName(ctx.fileKey(uploadPath), uploadPath)
    files.set(name, uploadPath)
    return publicFileUrl(ctx.token, name)
  }

  /** The parsed address when `value` is an absolute http(s) address. */
  const httpUrl = (value: unknown): URL | null => {
    if (typeof value !== "string") return null
    const trimmed = value.trim()
    if (!/^https?:\/\//i.test(trimmed)) return null
    try {
      const url = new URL(trimmed)
      return url.protocol === "http:" || url.protocol === "https:" ? url : null
    } catch {
      return null
    }
  }

  const isAppHost = (url: URL) => ctx.appHosts.includes(bareHostname(url.hostname))

  /**
   * An address the visitor's browser loads by itself, or null. Never one
   * into the app, public routes included: it would make a signed-in
   * reader's browser call the app with their session.
   */
  const externalMedia = (value: unknown): string | null => {
    const url = httpUrl(value)
    return url && !isAppHost(url) ? url.href : null
  }

  /** A clickable address outside the app or on another public page, or null. */
  const externalLink = (value: unknown): string | null => {
    const url = httpUrl(value)
    if (!url) return null
    return !isAppHost(url) || url.pathname.startsWith("/p/") ? url.href : null
  }

  /**
   * A picture's address (image, cover, icon picture): an uploaded file
   * becomes its public address; otherwise externalMedia or inline image
   * data.
   */
  const mediaUrl = (value: unknown): string | null => {
    if (typeof value !== "string" || !value) return null
    const uploadPath = uploadPathOfUrl(value)
    if (uploadPath) return servedFile(uploadPath)
    const trimmed = value.trim()
    if (/^data:image\//i.test(trimmed)) return trimmed
    return externalMedia(trimmed)
  }

  /** This page's icon: emoji and icon names stay, pictures follow mediaUrl. */
  const pageIcon = (value: unknown): string | null => {
    if (typeof value !== "string" || !value) return null
    if (value.startsWith("/") || value.startsWith("http")) return mediaUrl(value)
    return value
  }

  /** A link mark's address, or null when the link must go. */
  const linkHref = (value: unknown): string | null => {
    if (typeof value !== "string" || !value) return null
    const uploadPath = uploadPathOfUrl(value)
    if (uploadPath) return servedFile(uploadPath)
    const trimmed = value.trim()
    if (/^mailto:/i.test(trimmed)) return trimmed
    return externalLink(trimmed)
  }

  /** The attributes `rules` allow, each checked by its rule. */
  const pickAttrs = (
    raw: unknown,
    rules: Readonly<Record<string, AttrRule>>,
    except: readonly string[] = []
  ): Record<string, Json> => {
    const record = isRecord(raw) ? raw : {}
    const attrs: Record<string, Json> = {}
    for (const [key, rule] of Object.entries(rules)) {
      if (!except.includes(key)) attrs[key] = rule(own(record, key))
    }
    return attrs
  }

  const copyMarks = (raw: unknown): Json[] | undefined => {
    if (!Array.isArray(raw)) return undefined
    const marks: Json[] = []
    for (const item of raw) {
      if (!isRecord(item)) continue
      const type = own(item, "type")
      if (typeof type !== "string" || !hasOwnKey(PUBLIC_MARK_RULES, type)) continue
      const rawAttrs = own(item, "attrs")
      if (type === "link") {
        const href = linkHref(isRecord(rawAttrs) ? own(rawAttrs, "href") : null)
        // A link that must not stay is dropped; its text remains.
        if (!href) continue
        const title = isRecord(rawAttrs) ? own(rawAttrs, "title") : null
        marks.push({
          type,
          attrs: { href, ...(typeof title === "string" ? { title } : {}) },
        })
        continue
      }
      const rules = PUBLIC_MARK_RULES[type]
      marks.push(Object.keys(rules).length > 0 ? { type, attrs: pickAttrs(rawAttrs, rules) } : { type })
    }
    return marks.length > 0 ? marks : undefined
  }

  /** A page link or sub-page block: see the function comment. */
  const linkedPage = (pageId: unknown): Record<string, Json> => {
    const child = isSafeId(pageId) ? ctx.childPages.get(pageId) : undefined
    if (!child) return { pageId: null, title: PUBLIC_UNAVAILABLE_PAGE, icon: null }
    return { pageId: null, title: child.title, icon: linkedPageIcon(child.icon) }
  }

  /**
   * Attributes of a node. The types that point at pages, people or files
   * build theirs here; values they replace are never read, so a file named
   * only there is not served.
   */
  const nodeAttrs = (type: string, raw: Record<string, unknown>): Record<string, Json> => {
    const rules = PUBLIC_NODE_RULES[type]
    switch (type) {
      case "pageLink":
      case "subPage":
        return linkedPage(own(raw, "pageId"))
      case "pageMention":
        return { pageId: null, title: "" }
      case "personMention":
        return { userId: null, name: PUBLIC_PERSON_NAME }
      case "attachment": {
        const id = own(raw, "attachmentId")
        // Another page's attachment: nothing about it stays.
        if (!isSafeId(id) || !ctx.ownAttachments.has(id)) return pickAttrs({}, rules)
        attachments.add(id)
        return { ...pickAttrs(raw, rules, ["attachmentId"]), attachmentId: id }
      }
      case "image":
        return { ...pickAttrs(raw, rules, ["src"]), src: mediaUrl(own(raw, "src")) }
      case "linkCard":
        return {
          ...pickAttrs(raw, rules, ["url", "image"]),
          url: externalLink(own(raw, "url")),
          // The card shows remote pictures only (link-card.tsx), never an
          // uploaded file, so none is served for it.
          image: externalMedia(own(raw, "image")),
        }
      default:
        return pickAttrs(raw, rules)
    }
  }

  const copyNode = (value: unknown, depth: number): Json | null => {
    if (!isRecord(value) || depth > MAX_DEPTH) return null
    const type = own(value, "type")
    if (typeof type !== "string" || !hasOwnKey(PUBLIC_NODE_RULES, type)) return null

    if (type === "text") {
      const textValue = own(value, "text")
      if (typeof textValue !== "string" || textValue.length === 0) return null
      const marks = copyMarks(own(value, "marks"))
      return marks ? { type, text: textValue, marks } : { type, text: textValue }
    }

    const node: Record<string, Json> = { type }
    const raw = own(value, "attrs")
    if (Object.keys(PUBLIC_NODE_RULES[type]).length > 0) {
      node.attrs = nodeAttrs(type, isRecord(raw) ? raw : {})
    }

    const children = own(value, "content")
    if (Array.isArray(children)) {
      const content: Json[] = []
      for (const child of children) {
        const copied = copyNode(child, depth + 1)
        if (copied !== null) content.push(copied)
      }
      node.content = content
    }

    const marks = copyMarks(own(value, "marks"))
    if (marks) node.marks = marks
    return node
  }

  const stored = source.content
  const content =
    stored == null
      ? null
      : isRecord(stored) && own(stored, "type") === "doc"
        ? copyNode(stored, 0)
        : EMPTY_DOC

  return {
    document: {
      title: source.title,
      icon: pageIcon(source.icon),
      coverImage: mediaUrl(source.coverImage),
      content,
    },
    files,
    attachments,
  }
}
