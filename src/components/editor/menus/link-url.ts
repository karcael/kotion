/** Result of checking the address typed into the link popover. */
export type LinkUrlResult =
  | { ok: true; href: string }
  | { ok: false; error: "empty" | "invalid" | "protocol" }

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:"])
// A scheme as the URL standard defines it, followed by its colon.
const SCHEME = /^([a-z][a-z0-9+.-]*):(.*)$/i
// "localhost:3000" and "ornek.com:8080/a" look like a scheme but are a host
// with a port.
const PORT_AFTER_HOST = /^\d+(?:[/?#]|$)/
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/

/**
 * Turns what the user typed into a safe link address. An address without a
 * scheme gets "https://", an e-mail address gets "mailto:". Only http, https
 * and mailto are accepted; everything else (javascript:, data:, file: and the
 * like) is rejected. The accepted address is returned as typed, apart from
 * the added scheme.
 */
export function normalizeLinkUrl(input: string): LinkUrlResult {
  const text = input.trim()
  if (!text) return { ok: false, error: "empty" }
  // Browsers silently drop tabs and line breaks inside addresses, which can
  // hide a scheme ("java\tscript:"). Such input is never a real address.
  if (CONTROL_CHAR.test(text)) return { ok: false, error: "invalid" }

  let href: string
  const scheme = SCHEME.exec(text)
  if (scheme && !PORT_AFTER_HOST.test(scheme[2])) {
    const protocol = `${scheme[1].toLowerCase()}:`
    if (!ALLOWED_PROTOCOLS.has(protocol)) return { ok: false, error: "protocol" }
    href = text
  } else if (text.startsWith("//")) {
    href = `https:${text}`
  } else if (EMAIL.test(text)) {
    href = `mailto:${text}`
  } else {
    href = `https://${text}`
  }

  let url: URL
  try {
    url = new URL(href)
  } catch {
    return { ok: false, error: "invalid" }
  }
  // Checked again on the parsed address, which is what the browser opens.
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) return { ok: false, error: "protocol" }

  if (url.protocol === "mailto:") {
    return url.pathname ? { ok: true, href } : { ok: false, error: "invalid" }
  }
  const host = url.hostname
  const plausibleHost =
    host.includes(".") || host === "localhost" || host.startsWith("[")
  return plausibleHost ? { ok: true, href } : { ok: false, error: "invalid" }
}
