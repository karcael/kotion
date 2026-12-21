// Server-side fetch of a page for a link card, guarded against server-side
// request forgery:
//
// - The address must pass checkRemoteUrl (http or https, default port, no
//   credentials, no local name, no private IP literal).
// - Host names are resolved here, every answer must be a public address,
//   and the connection is made to that validated address (the network layer
//   pins it), so a second DNS answer cannot point the request elsewhere.
// - Redirects are followed by hand, at most three, and each hop goes through
//   the same checks.
// - One time limit covers DNS, connecting and reading; at most `maxBytes`
//   are read, only HTML is accepted, nothing identifying is sent.
// - The caller only learns "ok with values", "unreadable" or "refused";
//   remote bodies and error details never leave this module.
// - With `slots`, only so many previews run at once across the server; the
//   rest are answered at once as "unreadable" (the card shows the host).
//
// The network is injected (see node-network.ts for the real one), so all of
// this is tested without sockets.

import { checkRemoteUrl, isPublicAddress } from "./address-rules"
import { parseLinkMeta, type LinkMeta } from "./parse-meta"

export interface ResolvedAddress {
  address: string
  family: 4 | 6
}

export interface PinnedRequest {
  url: URL
  /** The validated address the connection must go to. */
  address: ResolvedAddress
  headers: Record<string, string>
  signal: AbortSignal
}

export interface RemoteResponse {
  status: number
  /** Header values by lower-case name. */
  headers: Record<string, string | undefined>
  body: AsyncIterable<Uint8Array>
  /** Stops the transfer and frees the connection. Safe to call twice. */
  close: () => void
}

export interface PreviewNetwork {
  /** All addresses the host name resolves to. */
  lookup: (hostname: string, signal: AbortSignal) => Promise<ResolvedAddress[]>
  /** Sends a GET to `request.url` over a connection to `request.address`. */
  request: (request: PinnedRequest) => Promise<RemoteResponse>
}

/** A shared limit on previews running at the same time. */
export interface PreviewSlots {
  /** Takes a slot and returns the function that gives it back, or null when all are taken. */
  tryTake: () => (() => void) | null
}

/** Previews one server runs at the same time. */
export const PREVIEW_MAX_RUNNING = 4

export function createPreviewSlots(max: number): PreviewSlots {
  let running = 0
  return {
    tryTake() {
      if (running >= max) return null
      running++
      let released = false
      return () => {
        if (released) return
        released = true
        running--
      }
    },
  }
}

export interface PreviewOptions {
  network: PreviewNetwork
  /** Shared limit; without it previews are not limited here. */
  slots?: PreviewSlots
  /** Limit for the whole operation. */
  timeoutMs?: number
  /** Most bytes read from the final page. */
  maxBytes?: number
  maxRedirects?: number
}

/** Why a page could not be read. Only for logs and tests. */
export type UnreadableReason =
  /** Too many previews were running; nothing was requested. */
  | "busy"
  | "dns"
  | "address"
  | "redirect"
  | "redirects"
  | "status"
  | "encoding"
  | "type"
  | "timeout"
  | "error"

export type PreviewOutcome =
  /** The address itself is not allowed. */
  | { status: "refused" }
  /** Allowed, but nothing could be read; the card shows the host only. */
  | { status: "unreadable"; reason: UnreadableReason; url: string }
  | { status: "ok"; url: string; meta: LinkMeta }

export const PREVIEW_TIMEOUT_MS = 6000
export const PREVIEW_MAX_BYTES = 512 * 1024
export const PREVIEW_MAX_REDIRECTS = 3

/**
 * Sent with every preview request. A generic browser-like agent without the
 * product name or contact details; no cookies, no credentials. Compression
 * is declined so the byte limit applies to what is parsed (a compressed
 * body could expand far beyond it).
 */
export const PREVIEW_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
  accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
  "accept-language": "tr,en;q=0.8",
  "accept-encoding": "identity",
})

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const HTML_TYPES = new Set(["text/html", "application/xhtml+xml"])
// The end of the head: nothing after it is needed.
const HEAD_END = /<\/head[\s>]|<body[\s>]/i

const LATIN1 = new TextDecoder("latin1")

interface Context {
  network: PreviewNetwork
  signal: AbortSignal
  maxBytes: number
  maxRedirects: number
  /** Responses not closed yet, closed by the caller when time runs out. */
  open: Set<RemoteResponse>
}

function closeResponse(response: RemoteResponse, open: Set<RemoteResponse>): void {
  open.delete(response)
  try {
    response.close()
  } catch {
    // Closing is best effort; the connection is gone either way.
  }
}

/** The address to connect to, or why there is none. */
async function pickAddress(
  url: URL,
  ipLiteral: string | null,
  context: Context
): Promise<ResolvedAddress | UnreadableReason> {
  // checkRemoteUrl has already validated a literal.
  if (ipLiteral) return { address: ipLiteral, family: ipLiteral.includes(":") ? 6 : 4 }

  let answers: ResolvedAddress[]
  try {
    answers = await context.network.lookup(url.hostname, context.signal)
  } catch {
    return "dns"
  }
  if (answers.length === 0) return "dns"
  // Every answer must be public: a name that also points inside is refused
  // as a whole, whichever answer the connection would have used.
  if (!answers.every((answer) => isPublicAddress(answer.address))) return "address"
  return answers[0]
}

function isHtml(contentType: string | undefined): boolean {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase()
  return HTML_TYPES.has(type)
}

/** Reads the body up to the byte limit or the end of the head. */
async function readHead(body: AsyncIterable<Uint8Array>, context: Context): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let total = 0
  let tail = ""
  for await (const chunk of body) {
    if (context.signal.aborted) break
    const room = context.maxBytes - total
    const piece = chunk.byteLength > room ? chunk.subarray(0, room) : chunk
    chunks.push(piece)
    total += piece.byteLength
    if (total >= context.maxBytes) break
    const text = tail + LATIN1.decode(piece)
    if (HEAD_END.test(text)) break
    tail = text.slice(-16)
  }

  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

async function readPreview(
  start: { url: URL; ipLiteral: string | null },
  context: Context
): Promise<LinkMeta | UnreadableReason> {
  let target = start
  for (let hop = 0; ; hop++) {
    const address = await pickAddress(target.url, target.ipLiteral, context)
    if (typeof address === "string") return address
    if (context.signal.aborted) return "timeout"

    const response = await context.network.request({
      url: target.url,
      address,
      headers: { ...PREVIEW_HEADERS },
      signal: context.signal,
    })
    context.open.add(response)
    try {
      if (context.signal.aborted) return "timeout"

      if (REDIRECT_STATUSES.has(response.status)) {
        if (hop >= context.maxRedirects) return "redirects"
        const location = response.headers.location
        if (!location) return "status"
        let next: URL
        try {
          next = new URL(location, target.url)
        } catch {
          return "redirect"
        }
        const checked = checkRemoteUrl(next)
        if (!checked.ok) return "redirect"
        target = checked
        continue
      }

      if (response.status < 200 || response.status > 299) return "status"
      const encoding = (response.headers["content-encoding"] ?? "").trim().toLowerCase()
      if (encoding !== "" && encoding !== "identity") return "encoding"
      if (!isHtml(response.headers["content-type"])) return "type"

      const bytes = await readHead(response.body, context)
      if (context.signal.aborted) return "timeout"
      const html = decodeHtml(bytes, response.headers["content-type"])
      return parseLinkMeta(html, target.url.href)
    } finally {
      closeResponse(response, context.open)
    }
  }
}

/**
 * Fetches the page behind `input` and reads its card values. Never throws;
 * every failure becomes "refused" (the address is not allowed) or
 * "unreadable" (allowed, but nothing usable came back in time).
 */
export async function fetchLinkPreview(
  input: string,
  options: PreviewOptions
): Promise<PreviewOutcome> {
  const checked = checkRemoteUrl(input)
  if (!checked.ok) return { status: "refused" }
  const url = checked.url.href

  const release = options.slots ? options.slots.tryTake() : () => {}
  if (!release) return { status: "unreadable", reason: "busy", url }
  try {
    return await runPreview(checked, options)
  } finally {
    // Given back once the work below has been aborted and its connections
    // closed.
    release()
  }
}

async function runPreview(
  checked: { url: URL; ipLiteral: string | null },
  options: PreviewOptions
): Promise<PreviewOutcome> {
  const url = checked.url.href
  const controller = new AbortController()
  const context: Context = {
    network: options.network,
    signal: controller.signal,
    maxBytes: options.maxBytes ?? PREVIEW_MAX_BYTES,
    maxRedirects: options.maxRedirects ?? PREVIEW_MAX_REDIRECTS,
    open: new Set(),
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<UnreadableReason>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve("timeout")
    }, options.timeoutMs ?? PREVIEW_TIMEOUT_MS)
  })
  const work = readPreview({ url: checked.url, ipLiteral: checked.ipLiteral }, context).catch(
    (): UnreadableReason => (controller.signal.aborted ? "timeout" : "error")
  )

  try {
    const result = await Promise.race([work, timeout])
    if (typeof result === "string") return { status: "unreadable", reason: result, url }
    return { status: "ok", url, meta: result }
  } finally {
    clearTimeout(timer)
    // Ends whatever is still running: a hanging lookup's request is never
    // sent, a hanging body is closed.
    controller.abort()
    for (const response of [...context.open]) closeResponse(response, context.open)
  }
}

const CHARSET_IN_TYPE = /charset\s*=\s*(["']?)([^"';\s]+)\1/i
const CHARSET_IN_META = /<meta[^>]*?charset\s*=\s*["']?\s*([a-z0-9_.:-]+)/i

function bomEncoding(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8"
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be"
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le"
  return null
}

/**
 * Turns the page bytes into text: a byte order mark wins, then the charset
 * of the Content-Type header, then a <meta> charset near the start, then
 * UTF-8. Unknown labels are skipped.
 */
export function decodeHtml(bytes: Uint8Array, contentType: string | undefined): string {
  const candidates = [
    bomEncoding(bytes),
    CHARSET_IN_TYPE.exec(contentType ?? "")?.[2] ?? null,
    CHARSET_IN_META.exec(LATIN1.decode(bytes.subarray(0, 1024)))?.[1] ?? null,
  ]
  for (const label of candidates) {
    if (!label) continue
    try {
      return new TextDecoder(label).decode(bytes)
    } catch {
      // Not a label this runtime knows; try the next source.
    }
  }
  return new TextDecoder("utf-8").decode(bytes)
}
