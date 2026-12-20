// In-memory sliding-window rate limiter. The app runs as a single process, so
// process memory is enough; counters reset on restart, which is acceptable for
// slowing down password guessing.

interface RateLimiterOptions {
  /** Attempts allowed per window. */
  limit: number
  windowMs: number
  now?: () => number
}

export interface RateLimitResult {
  allowed: boolean
  /** Seconds until the next attempt is allowed. 0 when allowed. */
  retryAfterSeconds: number
}

const MAX_TRACKED_KEYS = 10_000

export function createRateLimiter({
  limit,
  windowMs,
  now = Date.now,
}: RateLimiterOptions) {
  const attempts = new Map<string, number[]>()

  return {
    /** Records an attempt for the key and says whether it is allowed. */
    hit(key: string): RateLimitResult {
      const time = now()
      const recent = (attempts.get(key) ?? []).filter((t) => time - t < windowMs)

      if (recent.length >= limit) {
        attempts.set(key, recent)
        const retryAfterMs = windowMs - (time - recent[0])
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        }
      }

      recent.push(time)
      attempts.set(key, recent)

      // Keep memory bounded if many distinct keys show up.
      if (attempts.size > MAX_TRACKED_KEYS) {
        for (const [k, times] of attempts) {
          if (times.every((t) => time - t >= windowMs)) attempts.delete(k)
        }
      }
      return { allowed: true, retryAfterSeconds: 0 }
    },

    reset(key: string) {
      attempts.delete(key)
    },
  }
}

/** Best available client address behind Cloudflare Tunnel. */
export function clientAddress(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  )
}
