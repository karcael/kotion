// Where a state-changing request comes from, for routes that a browser could
// be tricked into calling from another site: a multipart form can be posted
// from anywhere, and the SameSite=Lax session cookie still rides along from
// a sibling subdomain. Pure, so it is tested without a server.

/** The part of the Headers interface used here. */
export interface HeaderSource {
  get: (name: string) => string | null
}

// A Host value: a name or IPv4 address, or an IPv6 address in brackets, with
// an optional port. Anything else (paths, credentials, spaces) is not a host.
const HOST_HEADER = /^(?:[A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?$/

const DEFAULT_PORTS: Readonly<Record<string, string>> = { "http:": "80", "https:": "443" }

interface Origin {
  protocol: string
  hostname: string
  port: string
}

const bareHostname = (hostname: string) => hostname.replace(/\.$/, "")

function parseOrigin(value: string): Origin | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (!url.hostname) return null
  return {
    protocol: url.protocol,
    hostname: bareHostname(url.hostname),
    port: url.port || DEFAULT_PORTS[url.protocol],
  }
}

/** True when the Host-style value names the same host and port as `origin`. */
function sameHost(origin: Origin, host: string | null): boolean {
  if (host === null) return false
  const value = host.trim()
  if (!HOST_HEADER.test(value)) return false
  let url: URL
  try {
    // Read with the origin's scheme, so a missing port means its default.
    url = new URL(`${origin.protocol}//${value}`)
  } catch {
    return false
  }
  const port = url.port || DEFAULT_PORTS[origin.protocol]
  return bareHostname(url.hostname) === origin.hostname && port === origin.port
}

/** The first entry of a header a chain of proxies may have appended to. */
function firstValue(header: string | null): string | null {
  if (header === null) return null
  return header.split(",")[0]?.trim() || null
}

/**
 * True when a state-changing request may be served:
 *
 * 1. Every current browser sends Sec-Fetch-Site; it must be "same-origin".
 * 2. Older browsers send no Sec-Fetch-Site but do send Origin with a POST or
 *    DELETE. Its host must be the one the request was sent to: the
 *    X-Forwarded-Host a proxy in front reports, or the Host header. The
 *    request URL is not used: behind the proxy or tunnel it carries the
 *    internal bind address. A browser cannot set either header itself on a
 *    request that skips the CORS preflight.
 * 3. A request with neither header does not come from a browser (curl,
 *    scripts); it still needs the session cookie.
 */
export function isSameOriginRequest(headers: HeaderSource): boolean {
  const fetchSite = headers.get("sec-fetch-site")
  if (fetchSite !== null) return fetchSite === "same-origin"

  const originHeader = headers.get("origin")
  if (originHeader === null) return true
  const origin = parseOrigin(originHeader)
  if (!origin) return false

  return [firstValue(headers.get("x-forwarded-host")), headers.get("host")].some((host) =>
    sameHost(origin, host)
  )
}
