// Rules that decide which addresses the server may fetch for a link preview,
// and which addresses a browser may load from a stored card. Pure functions
// without Node imports, so the editor can use the same rules.
//
// Everything fails closed: input that cannot be read is treated as private.

/** Longest address accepted anywhere in the link preview. */
export const MAX_URL_LENGTH = 2048

/** Why an address was refused. The client is only told "refused". */
export type RefusalReason = "invalid" | "scheme" | "credentials" | "port" | "host" | "address"

export type RemoteUrlCheck =
  | {
      ok: true
      url: URL
      /** The host as a bare IP address when the URL names one, else null. */
      ipLiteral: string | null
    }
  | { ok: false; reason: RefusalReason }

const DEFAULT_PORT: Record<string, string> = { "http:": "80", "https:": "443" }

// Names that never belong to a public web site: the loopback name, multicast
// DNS, names reserved for private networks or documentation, reverse lookup
// zones and Tor. Matched as the whole host or as its last labels.
const LOCAL_SUFFIXES = [
  "localhost",
  "local",
  "localdomain",
  "internal",
  "intranet",
  "private",
  "corp",
  "home",
  "lan",
  "test",
  "example",
  "invalid",
  "arpa",
  "onion",
]

// IPv4 ranges that are not public unicast (IANA special-purpose registry),
// as [network, prefix length].
const IPV4_BLOCKED: ReadonlyArray<readonly [string, number]> = [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT, also Alibaba Cloud metadata
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, also AWS, GCP and Azure metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments, also Oracle Cloud metadata
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // former 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, including the broadcast address
  ["168.63.129.16", 32], // Azure host endpoint (public address, internal service)
]

const IPV4_PART = /^(?:0|[1-9]\d{0,2})$/
const HEXTET = /^[0-9a-f]{1,4}$/i

/**
 * Reads a strict dotted-decimal IPv4 address ("192.0.2.1") into its four
 * bytes. Other spellings (octal, hex, a single number, leading zeros) are
 * refused: the URL parser has already turned them into this form, and DNS
 * answers always use it.
 */
export function parseIPv4(text: string): number[] | null {
  const parts = text.split(".")
  if (parts.length !== 4) return null
  const bytes: number[] = []
  for (const part of parts) {
    if (!IPV4_PART.test(part)) return null
    const value = Number(part)
    if (value > 255) return null
    bytes.push(value)
  }
  return bytes
}

function parseHextets(text: string): number[] | null {
  if (text === "") return []
  const out: number[] = []
  for (const group of text.split(":")) {
    if (!HEXTET.test(group)) return null
    out.push(parseInt(group, 16))
  }
  return out
}

/**
 * Reads an IPv6 address (full, "::" compressed or with a dotted IPv4 tail,
 * optionally in brackets) into its eight 16-bit groups. Zone ids ("%eth0")
 * are refused.
 */
export function parseIPv6(text: string): number[] | null {
  let s = text
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1)
  if (!s || s.length > 45 || !/^[0-9a-f:.]+$/i.test(s)) return null

  let tail: number[] = []
  if (s.includes(".")) {
    const lastColon = s.lastIndexOf(":")
    if (lastColon === -1) return null
    const v4 = parseIPv4(s.slice(lastColon + 1))
    if (!v4) return null
    tail = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]]
    // Keep a "::" right before the IPv4 part; drop a single separator.
    s = s.slice(0, lastColon + 1)
    if (!s.endsWith("::")) s = s.slice(0, -1)
  }

  const gap = s.indexOf("::")
  if (gap !== s.lastIndexOf("::")) return null

  if (gap === -1) {
    const groups = parseHextets(s)
    if (!groups) return null
    const all = [...groups, ...tail]
    return all.length === 8 ? all : null
  }

  const head = parseHextets(s.slice(0, gap))
  const rest = parseHextets(s.slice(gap + 2))
  if (!head || !rest) return null
  const missing = 8 - head.length - rest.length - tail.length
  if (missing < 1) return null
  return [...head, ...new Array<number>(missing).fill(0), ...rest, ...tail]
}

const toUint32 = (bytes: number[]) =>
  ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0

const IPV4_BLOCKED_RANGES = IPV4_BLOCKED.map(([network, bits]) => {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
  return { base: (toUint32(parseIPv4(network)!) & mask) >>> 0, mask }
})

function isPublicIPv4(bytes: number[]): boolean {
  const value = toUint32(bytes)
  return !IPV4_BLOCKED_RANGES.some(({ base, mask }) => ((value & mask) >>> 0) === base)
}

/** The IPv4 address in the last 32 bits of an IPv6 address. */
const embeddedIPv4 = (groups: number[]): number[] => [
  groups[6] >> 8,
  groups[6] & 0xff,
  groups[7] >> 8,
  groups[7] & 0xff,
]

function isPublicIPv6(groups: number[]): boolean {
  const [g0, g1, g2, g3, g4, g5] = groups

  // IPv4-mapped (::ffff:a.b.c.d): the connection goes to the IPv4 address.
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return isPublicIPv4(embeddedIPv4(groups))
  }
  // NAT64 well-known prefix (64:ff9b::a.b.c.d): a gateway forwards to IPv4.
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return isPublicIPv4(embeddedIPv4(groups))
  }

  // Only global unicast (2000::/3) is public. This leaves out the
  // unspecified and loopback addresses, IPv4-compatible forms, the local-use
  // NAT64 prefix, discard-only, unique-local (fc00::/7), link-local
  // (fe80::/10), site-local (fec0::/10) and multicast (ff00::/8).
  if ((g0 & 0xe000) !== 0x2000) return false

  // Special ranges inside 2000::/3.
  if (g0 === 0x2001 && g1 < 0x0200) return false // IETF protocol assignments, Teredo
  if (g0 === 0x2001 && g1 === 0x0db8) return false // documentation
  if (g0 === 0x2002) return false // 6to4, which embeds an IPv4 address
  if (g0 === 0x3fff && g1 >> 12 === 0) return false // documentation (3fff::/20)
  return true
}

/**
 * True when the address (as DNS returns it, or as a URL host) is a public
 * unicast address that a preview request may connect to.
 */
export function isPublicAddress(address: string): boolean {
  const v4 = parseIPv4(address)
  if (v4) return isPublicIPv4(v4)
  const v6 = parseIPv6(address)
  if (v6) return isPublicIPv6(v6)
  return false
}

/** The URL's host as a bare IP address, or null when it is a name. */
function ipLiteralOf(hostname: string): string | null {
  if (hostname.startsWith("[")) return hostname.slice(1, -1)
  return parseIPv4(hostname) ? hostname : null
}

/** Checks the host of a parsed URL; null when it may be contacted. */
function hostProblem(url: URL): "host" | "address" | null {
  const literal = ipLiteralOf(url.hostname)
  if (literal !== null) return isPublicAddress(literal) ? null : "address"

  const host = url.hostname.toLowerCase().replace(/\.$/, "")
  // A single label ("db", "wpad") is a name on the local network, such as
  // another container of the same deployment.
  if (!host || !host.includes(".")) return "host"
  const local = LOCAL_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
  return local ? "host" : null
}

function parseUrl(input: string | URL): URL | null {
  if (input instanceof URL) return input
  if (typeof input !== "string" || input.length > MAX_URL_LENGTH) return null
  try {
    return new URL(input.trim())
  } catch {
    return null
  }
}

/**
 * Decides whether the server may request this address. Only http and https
 * on their default ports, no credentials, no local host names and no IP
 * literal outside the public ranges. Host names still have to resolve to
 * public addresses; that is checked again at connection time.
 *
 * Ports: only 80 for http and 443 for https. Other ports on the internet
 * mostly belong to admin panels and services that were never meant to be
 * read by a crawler, and allowing them would let the server be used as a
 * port scanner. Public pages worth a card are served on the default ports.
 */
export function checkRemoteUrl(input: string | URL): RemoteUrlCheck {
  const url = parseUrl(input)
  if (!url) return { ok: false, reason: "invalid" }
  if (!(url.protocol in DEFAULT_PORT)) return { ok: false, reason: "scheme" }
  if (!url.hostname) return { ok: false, reason: "invalid" }
  if (url.username || url.password) return { ok: false, reason: "credentials" }
  // The URL parser drops the default port, so any port left is another one.
  if (url.port !== "") return { ok: false, reason: "port" }
  const problem = hostProblem(url)
  if (problem) return { ok: false, reason: problem }
  return { ok: true, url, ipLiteral: ipLiteralOf(url.hostname) }
}

/**
 * True for a picture address a browser may load from a stored card: http or
 * https, no credentials, and not a local name or a private IP literal. This
 * is a check of how the address is written, nothing more: it keeps the
 * obvious ways of pointing readers' browsers at their own network out, but a
 * public name that resolves to a private address still passes (the browser
 * resolves it, not this function), and so does the app's own origin, which
 * callers that show the picture must refuse themselves. Any port is allowed,
 * since the reader's browser, not the server, loads it.
 */
export function isSafeImageUrl(value: unknown): value is string {
  return toSafeImageUrl(value) !== null
}

/** The picture address in canonical form when isSafeImageUrl accepts it. */
export function toSafeImageUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null
  const url = parseUrl(value)
  if (!url || !(url.protocol in DEFAULT_PORT) || !url.hostname) return null
  if (url.username || url.password) return null
  return hostProblem(url) === null ? url.href : null
}

/**
 * The address as an absolute http or https URL without credentials, or null.
 * Used for the link a card opens; unlike the server rules it allows local
 * names and ports, because opening a link is the reader's own choice.
 */
export function toHttpUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null
  const url = parseUrl(value)
  if (!url || !(url.protocol in DEFAULT_PORT) || !url.hostname) return null
  if (url.username || url.password) return null
  return url.href
}

/** The host name to show for an address, without a leading "www.". */
export function displayHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./i, "")
  } catch {
    return ""
  }
}
