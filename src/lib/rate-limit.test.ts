import { describe, it, expect } from "vitest"
import { createRateLimiter } from "./rate-limit"

describe("createRateLimiter", () => {
  it("allows attempts up to the limit and blocks the next one", () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => 0 })
    expect(limiter.hit("k").allowed).toBe(true)
    expect(limiter.hit("k").allowed).toBe(true)
    expect(limiter.hit("k").allowed).toBe(true)
    expect(limiter.hit("k").allowed).toBe(false)
  })

  it("tells how long to wait", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: () => t })
    limiter.hit("k")
    t = 20_000
    expect(limiter.hit("k")).toEqual({ allowed: false, retryAfterSeconds: 40 })
  })

  it("allows again once the window has passed", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: () => t })
    limiter.hit("k")
    t = 60_001
    expect(limiter.hit("k").allowed).toBe(true)
  })

  it("counts keys separately", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: () => 0 })
    limiter.hit("a")
    expect(limiter.hit("b").allowed).toBe(true)
  })

  it("forgets a key on reset", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: () => 0 })
    limiter.hit("k")
    limiter.reset("k")
    expect(limiter.hit("k").allowed).toBe(true)
  })
})
