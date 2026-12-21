// Embeds (Video ve Gömme): which addresses can become a frame, and the frame
// address for each. A pasted address is reduced to a provider name and a
// small, strictly validated reference; the frame address is always rebuilt
// from those two on a fixed origin, never taken from the document. A stored
// document with an unknown provider or a malformed reference renders no
// frame at all.

export type EmbedProvider = "youtube" | "vimeo" | "googleMaps" | "openStreetMap"

export interface EmbedRef {
  provider: EmbedProvider
  /**
   * youtube: the 11-character video id.
   * vimeo: the numeric id, or "id/hash" for an unlisted video.
   * googleMaps: the `pb` value of an embed address, as written there.
   * openStreetMap: "minLon,minLat,maxLon,maxLat", optionally followed by
   * ";lat,lon" for a marker.
   */
  ref: string
  /** Start time in seconds (videos only), or null. */
  start: number | null
}

export interface EmbedProviderInfo {
  /** Name shown under the frame. */
  label: string
  /** Accessible name of the frame. */
  frameTitle: string
  kind: "video" | "map"
}

export const EMBED_PROVIDERS: Readonly<Record<EmbedProvider, EmbedProviderInfo>> = {
  youtube: { label: "YouTube", frameTitle: "YouTube Videosu", kind: "video" },
  vimeo: { label: "Vimeo", frameTitle: "Vimeo Videosu", kind: "video" },
  googleMaps: { label: "Google Haritalar", frameTitle: "Google Haritalar", kind: "map" },
  openStreetMap: { label: "OpenStreetMap", frameTitle: "OpenStreetMap Haritası", kind: "map" },
}

/**
 * Origins frames are loaded from. next.config.ts lists the same origins in
 * the Content-Security-Policy `frame-src`; a test keeps the two equal.
 */
export const EMBED_FRAME_ORIGINS = [
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
  "https://www.google.com",
  "https://www.openstreetmap.org",
] as const

/** Longest pasted text that is looked at (an embed snippet included). */
const MAX_INPUT_LENGTH = 8000
const MAX_PB_LENGTH = 4000
/** 99:59:59, longer than any video. */
const MAX_START_SECONDS = 359_999

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const VIMEO_ID = /^\d{1,12}$/
const VIMEO_HASH = /^[0-9a-f]{6,32}$/i
const VIMEO_REF = /^(\d{1,12})(?:\/([0-9a-f]{6,32}))?$/
// Characters of a pb value as Google writes it: unreserved characters, "!"
// separators and percent escapes. Nothing that could end the query.
const PB_RAW = /^!(?:[A-Za-z0-9!._~:*()'-]|%[0-9A-Fa-f]{2})+$/
// Decoded pb text never needs these; refusing them is a second line.
const PB_DECODED_FORBIDDEN = /[\u0000-\u001f\u007f<>"`\\]/
const COORD = /^-?\d{1,3}(?:\.\d{1,7})?$/
const TIME = /^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/i

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
])
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"])
const GOOGLE_HOSTS = new Set(["www.google.com", "google.com"])
const OSM_HOSTS = new Set(["www.openstreetmap.org", "openstreetmap.org"])

/** Frame size used to turn an OpenStreetMap zoom level into a box. */
const OSM_FRAME = { width: 800, height: 600 }

/** A start time ("90", "90s", "1m30s", "1h2m3s") in seconds, or null. */
function parseStart(value: string | null | undefined): number | null {
  if (!value) return null
  const match = TIME.exec(value.trim())
  if (!match || !(match[1] || match[2] || match[3])) return null
  const seconds =
    Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
  return toStart(seconds)
}

function toStart(value: unknown): number | null {
  const seconds = typeof value === "string" && /^\d{1,9}$/.test(value) ? Number(value) : value
  return typeof seconds === "number" &&
    Number.isInteger(seconds) &&
    seconds > 0 &&
    seconds <= MAX_START_SECONDS
    ? seconds
    : null
}

/** The value of `name` in a "#a=1&b=2" style fragment. */
function hashParam(url: URL, name: string): string | null {
  return new URLSearchParams(url.hash.replace(/^#/, "")).get(name)
}

/** The src of the first iframe in a pasted snippet, decoded. */
function iframeSrc(text: string): string | null {
  const tag = /<iframe\b[^>]*>/i.exec(text)?.[0]
  if (!tag) return null
  const match = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag)
  const raw = match?.[1] ?? match?.[2] ?? match?.[3]
  return raw ? raw.replace(/&amp;|&#0*38;|&#x0*26;/gi, "&") : null
}

/** Parses a pasted address; adds https:// when the scheme is missing. */
function toUrl(text: string): URL | null {
  const value = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text.replace(/^\/\//, "")}`
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  const webScheme = url.protocol === "https:" || url.protocol === "http:"
  if (!webScheme || url.port !== "" || url.username || url.password) return null
  return url
}

function fromYouTube(url: URL): EmbedRef | null {
  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split("/").filter(Boolean)
  let id: string | null = null

  if (host === "youtu.be") {
    if (segments.length === 1) id = segments[0]
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (segments.length === 1 && segments[0] === "watch") {
      id = url.searchParams.get("v")
    } else if (
      segments.length === 2 &&
      ["shorts", "embed", "live", "v"].includes(segments[0])
    ) {
      id = segments[1]
    }
  } else {
    return null
  }

  if (!id || !YOUTUBE_ID.test(id)) return null
  const start =
    parseStart(url.searchParams.get("t")) ??
    parseStart(url.searchParams.get("start")) ??
    parseStart(hashParam(url, "t"))
  return { provider: "youtube", ref: id, start }
}

function fromVimeo(url: URL): EmbedRef | null {
  const host = url.hostname.toLowerCase()
  if (!VIMEO_HOSTS.has(host)) return null
  const segments = url.pathname.split("/").filter(Boolean)
  let id: string | undefined
  let hash: string | null = null

  if (host === "player.vimeo.com") {
    if (segments.length !== 2 || segments[0] !== "video") return null
    id = segments[1]
    hash = url.searchParams.get("h")
  } else if (segments.length === 1 || segments.length === 2) {
    // vimeo.com/<id> or vimeo.com/<id>/<hash> (unlisted).
    id = segments[0]
    hash = segments[1] ?? null
  } else if (segments.length === 3 && segments[0] === "channels") {
    id = segments[2]
  } else if (
    segments.length === 4 &&
    ((segments[0] === "groups" && segments[2] === "videos") ||
      (["album", "showcase"].includes(segments[0]) && segments[2] === "video"))
  ) {
    id = segments[3]
  }

  if (!id || !VIMEO_ID.test(id)) return null
  if (hash !== null && !VIMEO_HASH.test(hash)) return null
  const ref = hash ? `${id}/${hash.toLowerCase()}` : id
  return { provider: "vimeo", ref, start: parseStart(hashParam(url, "t")) }
}

/** A pb value that is safe to put back into an embed address, or null. */
function validPb(raw: string | null | undefined): string | null {
  if (!raw || raw.length > MAX_PB_LENGTH || !PB_RAW.test(raw)) return null
  try {
    if (PB_DECODED_FORBIDDEN.test(decodeURIComponent(raw))) return null
  } catch {
    return null
  }
  return raw
}

function fromGoogleMaps(url: URL): EmbedRef | null {
  if (!GOOGLE_HOSTS.has(url.hostname.toLowerCase()) || url.pathname !== "/maps/embed") return null
  // Read the raw value: it goes back into the address exactly as written.
  const raw = url.search
    .replace(/^\?/, "")
    .split("&")
    .find((part) => part.startsWith("pb="))
    ?.slice(3)
  const pb = validPb(raw)
  return pb ? { provider: "googleMaps", ref: pb, start: null } : null
}

const roundCoord = (value: number) => String(Number(value.toFixed(6)))

interface Box {
  minLon: number
  minLat: number
  maxLon: number
  maxLat: number
}

const validLat = (lat: number) => Number.isFinite(lat) && lat >= -90 && lat <= 90
const validLon = (lon: number) => Number.isFinite(lon) && lon >= -180 && lon <= 180

function parseCoords(text: string | null | undefined, count: number): number[] | null {
  if (!text) return null
  const parts = text.split(",")
  if (parts.length !== count || !parts.every((p) => COORD.test(p.trim()))) return null
  return parts.map((p) => Number(p.trim()))
}

function parseBox(text: string | null | undefined): Box | null {
  const values = parseCoords(text, 4)
  if (!values) return null
  const [minLon, minLat, maxLon, maxLat] = values
  if (![minLon, maxLon].every(validLon) || ![minLat, maxLat].every(validLat)) return null
  if (minLon >= maxLon || minLat >= maxLat) return null
  return { minLon, minLat, maxLon, maxLat }
}

function parseMarker(text: string | null | undefined): [number, number] | null {
  const values = parseCoords(text, 2)
  if (!values) return null
  const [lat, lon] = values
  return validLat(lat) && validLon(lon) ? [lat, lon] : null
}

function osmRef(box: Box, marker: [number, number] | null): string {
  const bbox = [box.minLon, box.minLat, box.maxLon, box.maxLat].map(roundCoord).join(",")
  return marker ? `${bbox};${marker.map(roundCoord).join(",")}` : bbox
}

/** The box a frame shows around a centre at a zoom level. */
function boxAround(lat: number, lon: number, zoom: number): Box {
  const degreesPerPixel = 360 / (256 * 2 ** zoom)
  const halfLon = (OSM_FRAME.width / 2) * degreesPerPixel
  const halfLat = (OSM_FRAME.height / 2) * degreesPerPixel * Math.cos((lat * Math.PI) / 180)
  return {
    minLon: Math.max(-180, lon - halfLon),
    minLat: Math.max(-90, lat - halfLat),
    maxLon: Math.min(180, lon + halfLon),
    maxLat: Math.min(90, lat + halfLat),
  }
}

function fromOpenStreetMap(url: URL): EmbedRef | null {
  if (!OSM_HOSTS.has(url.hostname.toLowerCase())) return null

  if (url.pathname === "/export/embed.html") {
    const box = parseBox(url.searchParams.get("bbox"))
    if (!box) return null
    const marker = parseMarker(url.searchParams.get("marker"))
    return { provider: "openStreetMap", ref: osmRef(box, marker), start: null }
  }

  // Map links: #map=<zoom>/<lat>/<lon>, the marker in mlat and mlon.
  const view = /^(\d{1,2})\/(-?\d{1,3}(?:\.\d{1,7})?)\/(-?\d{1,3}(?:\.\d{1,7})?)$/.exec(
    hashParam(url, "map") ?? ""
  )
  if (!view) return null
  const [zoom, lat, lon] = [Number(view[1]), Number(view[2]), Number(view[3])]
  if (zoom > 20 || !validLat(lat) || !validLon(lon)) return null
  const mlat = url.searchParams.get("mlat")
  const mlon = url.searchParams.get("mlon")
  const marker = mlat && mlon ? parseMarker(`${mlat},${mlon}`) : null
  const box = boxAround(lat, lon, zoom)
  if (box.minLon >= box.maxLon || box.minLat >= box.maxLat) return null
  return { provider: "openStreetMap", ref: osmRef(box, marker), start: null }
}

/**
 * Turns a pasted address, or a pasted <iframe> snippet, into an embed of an
 * allowed provider. Null for anything else (including Google Maps share
 * links, which cannot be framed without an API key).
 */
export function parseEmbedInput(input: string): EmbedRef | null {
  const text = input.trim()
  if (!text || text.length > MAX_INPUT_LENGTH) return null
  const address = /^<iframe\b/i.test(text) ? iframeSrc(text) : text
  if (!address || /\s/.test(address.trim())) return null
  const url = toUrl(address.trim())
  if (!url) return null
  return fromYouTube(url) ?? fromVimeo(url) ?? fromGoogleMaps(url) ?? fromOpenStreetMap(url)
}

const isProvider = (value: unknown): value is EmbedProvider =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(EMBED_PROVIDERS, value)

/** Splits an OpenStreetMap reference, or null when it is malformed. */
function parseOsmRef(ref: string): { box: Box; marker: [number, number] | null } | null {
  const [bbox, marker, extra] = ref.split(";")
  if (extra !== undefined) return null
  const box = parseBox(bbox)
  if (!box) return null
  if (marker === undefined) return { box, marker: null }
  const point = parseMarker(marker)
  return point ? { box, marker: point } : null
}

function validRef(provider: EmbedProvider, ref: string): boolean {
  switch (provider) {
    case "youtube":
      return YOUTUBE_ID.test(ref)
    case "vimeo":
      return VIMEO_REF.test(ref)
    case "googleMaps":
      return validPb(ref) !== null
    case "openStreetMap":
      return parseOsmRef(ref) !== null
  }
}

/**
 * Checks stored attributes (from a saved document or pasted HTML) and
 * returns them in canonical form, or null when they cannot be trusted.
 */
export function normalizeEmbedRef(value: unknown): EmbedRef | null {
  if (!value || typeof value !== "object") return null
  const { provider, ref, start } = value as Record<string, unknown>
  if (!isProvider(provider) || typeof ref !== "string" || !validRef(provider, ref)) return null
  const isVideo = EMBED_PROVIDERS[provider].kind === "video"
  return { provider, ref, start: isVideo ? toStart(start) : null }
}

/** The frame address, built only from validated values, or null. */
export function embedSrc(value: EmbedRef): string | null {
  const embed = normalizeEmbedRef(value)
  if (!embed) return null
  const { ref, start } = embed

  switch (embed.provider) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${ref}${start ? `?start=${start}` : ""}`
    case "vimeo": {
      const [id, hash] = ref.split("/")
      const query = hash ? `?dnt=1&h=${hash}` : "?dnt=1"
      return `https://player.vimeo.com/video/${id}${query}${start ? `#t=${start}s` : ""}`
    }
    case "googleMaps":
      return `https://www.google.com/maps/embed?pb=${ref}`
    case "openStreetMap": {
      const { box, marker } = parseOsmRef(ref)!
      const bbox = [box.minLon, box.minLat, box.maxLon, box.maxLat].map(roundCoord).join("%2C")
      const pin = marker ? `&marker=${marker.map(roundCoord).join("%2C")}` : ""
      return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik${pin}`
    }
  }
}

/** The zoom level at which the box roughly fills the frame. */
function zoomFor(box: Box): number {
  const span = Math.max(box.maxLon - box.minLon, 1e-9)
  const zoom = Math.log2((360 * OSM_FRAME.width) / (256 * span))
  return Math.min(19, Math.max(0, Math.round(zoom)))
}

/**
 * The provider's own page for the embed: shown as a link in exported files
 * and under the frame. Null when the values cannot be trusted.
 */
export function embedPageUrl(value: EmbedRef): string | null {
  const embed = normalizeEmbedRef(value)
  if (!embed) return null
  const { ref, start } = embed

  switch (embed.provider) {
    case "youtube":
      return `https://www.youtube.com/watch?v=${ref}${start ? `&t=${start}s` : ""}`
    case "vimeo":
      return `https://vimeo.com/${ref}${start ? `#t=${start}s` : ""}`
    case "googleMaps":
      // A pb value has no share address; its embed page opens on its own.
      return embedSrc(embed)
    case "openStreetMap": {
      const { box, marker } = parseOsmRef(ref)!
      const [lat, lon] = marker ?? [(box.minLat + box.maxLat) / 2, (box.minLon + box.maxLon) / 2]
      const view = `#map=${zoomFor(box)}/${roundCoord(lat)}/${roundCoord(lon)}`
      const pin = marker ? `?mlat=${roundCoord(marker[0])}&mlon=${roundCoord(marker[1])}` : ""
      return `https://www.openstreetmap.org/${pin}${view}`
    }
  }
}
