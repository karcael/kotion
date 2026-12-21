// Reads the title, description, picture and site name of a web page from the
// head of its HTML. A small tolerant scanner instead of a full HTML parser:
// it only needs <title>, <meta> and <base>, it must survive any input, and it
// runs in linear time (an unterminated tag or comment ends the scan instead
// of being retried from the next character).

import { MAX_URL_LENGTH, isSafeImageUrl } from "./address-rules"

export interface LinkMeta {
  title: string | null
  description: string | null
  /** Absolute http or https address of a public picture. */
  image: string | null
  site: string | null
}

export const MAX_TITLE_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 300
export const MAX_SITE_LENGTH = 100

const TITLE_KEYS = ["og:title", "twitter:title"]
const DESCRIPTION_KEYS = ["og:description", "twitter:description", "description"]
const IMAGE_KEYS = [
  "og:image",
  "og:image:secure_url",
  "og:image:url",
  "twitter:image",
  "twitter:image:src",
]
const SITE_KEYS = ["og:site_name"]

// Elements whose content is text, not markup: tags inside them are skipped.
const RAW_TEXT = new Set([
  "script",
  "style",
  "template",
  "noscript",
  "textarea",
  "iframe",
  "noframes",
  "xmp",
  "svg",
  "math",
])

// Named references that show up in page titles and descriptions. Anything
// else is left as written.
const NAMED_ENTITIES: Record<string, number> = {
  amp: 0x26, lt: 0x3c, gt: 0x3e, quot: 0x22, apos: 0x27, nbsp: 0xa0,
  copy: 0xa9, reg: 0xae, trade: 0x2122, hellip: 0x2026, mdash: 0x2014, ndash: 0x2013,
  lsquo: 0x2018, rsquo: 0x2019, sbquo: 0x201a, ldquo: 0x201c, rdquo: 0x201d,
  bdquo: 0x201e, laquo: 0xab, raquo: 0xbb, lsaquo: 0x2039, rsaquo: 0x203a,
  middot: 0xb7, bull: 0x2022, deg: 0xb0, euro: 0x20ac, pound: 0xa3, yen: 0xa5,
  cent: 0xa2, times: 0xd7, divide: 0xf7, plusmn: 0xb1, sect: 0xa7, para: 0xb6,
  iexcl: 0xa1, iquest: 0xbf, shy: 0xad, ordf: 0xaa, ordm: 0xba, micro: 0xb5,
  szlig: 0xdf, aelig: 0xe6, AElig: 0xc6, oslash: 0xf8, Oslash: 0xd8,
  aring: 0xe5, Aring: 0xc5, ntilde: 0xf1, Ntilde: 0xd1, yuml: 0xff,
  ccedil: 0xe7, Ccedil: 0xc7, ouml: 0xf6, Ouml: 0xd6, uuml: 0xfc, Uuml: 0xdc,
  gbreve: 0x11f, Gbreve: 0x11e, scedil: 0x15f, Scedil: 0x15e,
  inodot: 0x131, imath: 0x131, Idot: 0x130,
}
// Letters with grave, acute, circumflex, tilde and diaeresis accents.
for (const [base, codes] of Object.entries({
  a: [0xe0, 0xe1, 0xe2, 0xe3, 0xe4],
  e: [0xe8, 0xe9, 0xea, 0, 0xeb],
  i: [0xec, 0xed, 0xee, 0, 0xef],
  o: [0xf2, 0xf3, 0xf4, 0xf5, 0],
  u: [0xf9, 0xfa, 0xfb, 0, 0],
})) {
  ;["grave", "acute", "circ", "tilde", "uml"].forEach((accent, index) => {
    const code = codes[index]
    if (!code) return
    NAMED_ENTITIES[`${base}${accent}`] ??= code
    NAMED_ENTITIES[`${base.toUpperCase()}${accent}`] ??= code - 0x20
  })
}

const ENTITY = /&(?:#(\d{1,8})|#[xX]([0-9a-fA-F]{1,8})|([a-zA-Z][a-zA-Z0-9]{1,31}));/g

function fromCodePoint(code: number): string {
  const invalid = code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
  return String.fromCodePoint(invalid ? 0xfffd : code)
}

/** Decodes character references (named, decimal and hex). */
export function decodeEntities(text: string): string {
  return text.replace(ENTITY, (match, decimal?: string, hex?: string, name?: string) => {
    if (decimal) return fromCodePoint(Number(decimal))
    if (hex) return fromCodePoint(parseInt(hex, 16))
    // Own keys only: "&constructor;" must not find Object.prototype.
    const code = name && Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : undefined
    return code === undefined ? match : String.fromCodePoint(code)
  })
}

// Control characters, zero-width characters and bidirectional overrides,
// which could hide or reorder what the card shows.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

/**
 * Collapses whitespace, removes invisible characters and caps the length at
 * `max` characters (a cut text ends with an ellipsis). Null when nothing is
 * left.
 */
export function cleanText(value: string | null | undefined, max: number): string | null {
  if (!value) return null
  const text = value.replace(/\s+/g, " ").replace(INVISIBLE, "").trim()
  if (!text) return null
  // At most two UTF-16 units per character, so this keeps every character
  // that can be shown without building a huge array.
  const chars = Array.from(text.slice(0, max * 2 + 2))
  if (chars.length <= max) return text
  return `${chars.slice(0, max - 1).join("").trimEnd()}\u2026`
}

const isSpace = (c: string) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f"
const isLetter = (c: string) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z")
const isNameChar = (c: string) => isLetter(c) || (c >= "0" && c <= "9") || c === "-" || c === ":"

interface Tag {
  attrs: Map<string, string>
  /** Index right after the closing ">". */
  end: number
}

/** Reads the attributes of a tag up to its ">", or null if it never ends. */
function readAttributes(html: string, start: number): Tag | null {
  const n = html.length
  const attrs = new Map<string, string>()
  let i = start
  while (i < n) {
    const c = html[i]
    if (c === ">") return { attrs, end: i + 1 }
    if (isSpace(c) || c === "/") {
      i++
      continue
    }

    const nameStart = i
    while (i < n && !isSpace(html[i]) && html[i] !== "/" && html[i] !== ">" && html[i] !== "=") i++
    if (i === nameStart) {
      // A stray "=" without a name.
      i++
      continue
    }
    const name = html.slice(nameStart, i).toLowerCase()
    while (i < n && isSpace(html[i])) i++
    if (html[i] !== "=") {
      if (!attrs.has(name)) attrs.set(name, "")
      continue
    }
    i++
    while (i < n && isSpace(html[i])) i++

    let value: string
    const quote = html[i]
    if (quote === '"' || quote === "'") {
      const close = html.indexOf(quote, i + 1)
      if (close === -1) return null
      value = html.slice(i + 1, close)
      i = close + 1
    } else {
      const valueStart = i
      while (i < n && !isSpace(html[i]) && html[i] !== ">") i++
      value = html.slice(valueStart, i)
    }
    if (!attrs.has(name)) attrs.set(name, value)
  }
  return null
}

/** Index of the closing tag "</name" at or after `from`, or -1. */
function findClosingTag(html: string, name: string, from: number): number {
  const pattern = new RegExp(`</${name}(?=[\\s/>]|$)`, "gi")
  pattern.lastIndex = from
  return pattern.exec(html)?.index ?? -1
}

interface HeadValues {
  meta: Map<string, string>
  title: string | null
  base: string | null
}

/** Collects <meta>, the first <title> and the first <base> of the head. */
function scanHead(html: string): HeadValues {
  const meta = new Map<string, string>()
  let title: string | null = null
  let base: string | null = null
  const n = html.length
  let i = 0

  while (i < n) {
    const open = html.indexOf("<", i)
    if (open === -1 || open + 1 >= n) break
    const next = html[open + 1]

    if (html.startsWith("<!--", open)) {
      const close = html.indexOf("-->", open + 4)
      if (close === -1) break
      i = close + 3
      continue
    }
    if (next === "!" || next === "?") {
      // Doctype, CDATA or a processing instruction.
      const close = html.indexOf(">", open + 2)
      if (close === -1) break
      i = close + 1
      continue
    }
    if (next === "/") {
      let j = open + 2
      while (j < n && isNameChar(html[j])) j++
      const name = html.slice(open + 2, j).toLowerCase()
      if (name === "head") break
      const close = html.indexOf(">", j)
      if (close === -1) break
      i = close + 1
      continue
    }
    if (!isLetter(next)) {
      i = open + 1
      continue
    }

    let j = open + 1
    while (j < n && isNameChar(html[j])) j++
    const name = html.slice(open + 1, j).toLowerCase()
    if (name === "body") break

    const tag = readAttributes(html, j)
    if (!tag) break
    i = tag.end

    if (name === "meta") {
      const key = (tag.attrs.get("property") || tag.attrs.get("name") || "").trim().toLowerCase()
      const content = tag.attrs.get("content")
      if (key && content !== undefined && !meta.has(key)) meta.set(key, content)
    } else if (name === "base") {
      const href = tag.attrs.get("href")
      if (base === null && href) base = href
    } else if (name === "title" || RAW_TEXT.has(name)) {
      const close = findClosingTag(html, name, i)
      if (name === "title" && title === null) {
        title = html.slice(i, close === -1 ? n : close)
      }
      if (close === -1) break
      i = close + name.length + 2
    }
  }

  return { meta, title, base }
}

/** The absolute picture address, if it is a public http or https one. */
function resolveImage(value: string, baseUrl: string): string | null {
  const raw = decodeEntities(value).trim()
  if (!raw) return null
  let href: string
  try {
    href = new URL(raw, baseUrl).href
  } catch {
    return null
  }
  return href.length <= MAX_URL_LENGTH && isSafeImageUrl(href) ? href : null
}

/** The base for relative addresses: a <base href> that is http(s), else the page. */
function baseFor(base: string | null, pageUrl: string): string {
  if (!base) return pageUrl
  try {
    const url = new URL(decodeEntities(base).trim(), pageUrl)
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : pageUrl
  } catch {
    return pageUrl
  }
}

/**
 * Extracts the card values from a page. Open Graph wins over Twitter tags,
 * which win over <title> and the plain meta description. `pageUrl` is the
 * address the HTML was finally served from (after redirects); relative
 * picture addresses are resolved against it.
 */
export function parseLinkMeta(html: string, pageUrl: string): LinkMeta {
  const head = scanHead(html)
  const first = (keys: string[], max: number, extra?: string | null) => {
    for (const key of keys) {
      const value = cleanText(decodeEntities(head.meta.get(key) ?? ""), max)
      if (value) return value
    }
    return extra === undefined ? null : cleanText(decodeEntities(extra ?? ""), max)
  }

  const baseUrl = baseFor(head.base, pageUrl)
  let image: string | null = null
  for (const key of IMAGE_KEYS) {
    const value = head.meta.get(key)
    image = value ? resolveImage(value, baseUrl) : null
    if (image) break
  }

  return {
    title: first(TITLE_KEYS, MAX_TITLE_LENGTH, head.title),
    description: first(DESCRIPTION_KEYS, MAX_DESCRIPTION_LENGTH),
    image,
    site: first(SITE_KEYS, MAX_SITE_LENGTH),
  }
}
