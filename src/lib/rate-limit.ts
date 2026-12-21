// In-memory sliding-window rate limiter. The app runs as a single process, so
// process memory is enough; counters reset on restart, which is acceptable for
// slowing down password guessing.
//
// Memory stays bounded: keys are kept in the order of their last recorded
// attempt (Map insertion order), so keys whose window has passed sit at the
// front and are dropped a few at a time on each attempt, and past `maxKeys`
// the key with the oldest last attempt is evicted first.

interface RateLimiterOptions {
  /** Attempts allowed per window. */
  limit: number
  windowMs: number
  /** Most keys kept at once; the oldest are evicted first. */
  maxKeys?: number
  now?: () => number
}

export interface RateLimitResult {
  allowed: boolean
  /** Seconds until the next attempt is allowed. 0 when allowed. */
  retryAfterSeconds: number
}

export const MAX_TRACKED_KEYS = 10_000

export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = MAX_TRACKED_KEYS,
  now = Date.now,
}: RateLimiterOptions) {
  // Attempt times per key, oldest first. Ordered by last recorded attempt.
  const attempts = new Map<string, number[]>()

  const recentOf = (key: string, time: number) =>
    (attempts.get(key) ?? []).filter((t) => time - t < windowMs)

  /**
   * Drops keys from the front while their last attempt is outside the
   * window. Every key behind the first live one was hit later, so the walk
   * stops there: the cost is the number of expired keys, not the map size.
   */
  const pruneExpired = (time: number) => {
    for (const [key, times] of attempts) {
      const last = times[times.length - 1]
      if (last !== undefined && time - last < windowMs) break
      attempts.delete(key)
    }
  }

  const refused = (recent: number[], time: number): RateLimitResult => ({
    allowed: false,
    retryAfterSeconds: Math.ceil((windowMs - (time - recent[0])) / 1000),
  })

  return {
    /** Records an attempt for the key and says whether it is allowed. */
    hit(key: string): RateLimitResult {
      const time = now()
      pruneExpired(time)
      const recent = recentOf(key, time)

      if (recent.length >= limit) {
        // Not recorded, so the key keeps its place in the order.
        attempts.set(key, recent)
        return refused(recent, time)
      }

      recent.push(time)
      // Re-inserted so the map stays ordered by last attempt.
      attempts.delete(key)
      attempts.set(key, recent)
      while (attempts.size > maxKeys) {
        const oldest = attempts.keys().next().value
        if (oldest === undefined) break
        attempts.delete(oldest)
      }
      return { allowed: true, retryAfterSeconds: 0 }
    },

    /**
     * Whether the key is out of attempts right now, without recording one.
     * For limits that count only failures: check first, record on failure.
     */
    isLimited(key: string): RateLimitResult {
      const time = now()
      const recent = recentOf(key, time)
      return recent.length < limit ? { allowed: true, retryAfterSeconds: 0 } : refused(recent, time)
    },

    reset(key: string) {
      attempts.delete(key)
    },

    /** Number of keys held; for tests and diagnostics. */
    get size() {
      return attempts.size
    },
  }
}

/** Best available client address behind Cloudflare Tunnel. */
export function clientAddress(request: { headers: { get(name: string): string | null } }): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  )
}

/**
 * The key an address is counted under. One subscriber usually holds a whole
 * IPv6 /64 and can pick any address inside it, so IPv6 addresses are counted
 * per /64 ("2001:db8:0:1::/64"). An IPv4 address, also one written as an
 * IPv4-mapped IPv6 address, stays as it is. Anything that is not an address
 * is used unchanged.
 */
export function addressBucket(address: string): string {
  const value = address.trim().toLowerCase()
  if (!value.includes(":")) return value

  const hextets = expandIpv6(value.replace(/^\[|\]$/g, "").replace(/%.*$/, ""))
  if (!hextets) return value

  // ::ffff:a.b.c.d is an IPv4 client.
  if (hextets.slice(0, 5).every((h) => h === 0) && hextets[5] === 0xffff) {
    return [hextets[6] >> 8, hextets[6] & 0xff, hextets[7] >> 8, hextets[7] & 0xff].join(".")
  }
  return `${hextets.slice(0, 4).map((h) => h.toString(16)).join(":")}::/64`
}

const HEXTET = /^[0-9a-f]{1,4}$/
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/

/** The eight 16-bit groups of an IPv6 address, or null when it is not one. */
function expandIpv6(value: string): number[] | null {
  const halves = value.split("::")
  if (halves.length > 2) return null

  const parse = (part: string): number[] | null => {
    if (part === "") return []
    const groups: number[] = []
    const pieces = part.split(":")
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]
      const v4 = i === pieces.length - 1 ? IPV4.exec(piece) : null
      if (v4) {
        const bytes = v4.slice(1).map(Number)
        if (bytes.some((b) => b > 255)) return null
        groups.push((bytes[0] << 8) | bytes[1], (bytes[2] << 8) | bytes[3])
        continue
      }
      if (!HEXTET.test(piece)) return null
      groups.push(parseInt(piece, 16))
    }
    return groups
  }

  const head = parse(halves[0])
  const tail = halves.length === 2 ? parse(halves[1]) : []
  if (!head || !tail) return null
  if (halves.length === 1) return head.length === 8 ? head : null
  const missing = 8 - head.length - tail.length
  if (missing < 1) return null
  return [...head, ...new Array<number>(missing).fill(0), ...tail]
}
