import { describe, it, expect } from "vitest"
import { addressBucket, createRateLimiter } from "./rate-limit"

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

describe("isLimited", () => {
  it("reports the state without recording an attempt", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => t })
    expect(limiter.isLimited("k").allowed).toBe(true)
    limiter.hit("k")
    expect(limiter.isLimited("k").allowed).toBe(true)
    limiter.hit("k")
    t = 15_000
    expect(limiter.isLimited("k")).toEqual({ allowed: false, retryAfterSeconds: 45 })
    expect(limiter.isLimited("k")).toEqual({ allowed: false, retryAfterSeconds: 45 })
    t = 60_001
    expect(limiter.isLimited("k").allowed).toBe(true)
  })
})

describe("memory bounds", () => {
  it("never holds more than maxKeys keys and evicts the oldest first", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 3, now: () => t })
    for (const key of ["a", "b", "c"]) {
      limiter.hit(key)
      t += 1
    }
    expect(limiter.size).toBe(3)
    limiter.hit("d")
    expect(limiter.size).toBe(3)
    // "a" was the oldest and is gone; the others are still blocked.
    expect(limiter.isLimited("a").allowed).toBe(true)
    expect(limiter.isLimited("b").allowed).toBe(false)
    expect(limiter.isLimited("c").allowed).toBe(false)
    expect(limiter.isLimited("d").allowed).toBe(false)
  })

  it("moves a key to the back when it is hit again", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 5, windowMs: 60_000, maxKeys: 2, now: () => t })
    limiter.hit("a")
    t = 1
    limiter.hit("b")
    t = 2
    limiter.hit("a")
    t = 3
    limiter.hit("c")
    // "b" had the oldest last attempt.
    limiter.hit("a")
    limiter.hit("a")
    limiter.hit("a")
    expect(limiter.isLimited("a").allowed).toBe(false)
    expect(limiter.size).toBe(2)
  })

  it("drops keys whose window has passed without a full sweep", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 3, windowMs: 1_000, now: () => t })
    for (let i = 0; i < 100; i++) limiter.hit(`old${i}`)
    expect(limiter.size).toBe(100)
    t = 1_000
    limiter.hit("new")
    expect(limiter.size).toBe(1)
  })

  it("keeps live keys behind an expired one", () => {
    let t = 0
    const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, now: () => t })
    limiter.hit("old")
    t = 500
    limiter.hit("live")
    t = 1_200
    limiter.hit("other")
    expect(limiter.size).toBe(2)
    expect(limiter.isLimited("live").allowed).toBe(false)
  })
})

describe("addressBucket", () => {
  it("counts IPv6 addresses per /64", () => {
    expect(addressBucket("2001:db8:0:1::5")).toBe("2001:db8:0:1::/64")
    expect(addressBucket("2001:0DB8:0000:0001:ffff:1:2:3")).toBe("2001:db8:0:1::/64")
    expect(addressBucket("[2001:db8::1]")).toBe("2001:db8:0:0::/64")
    expect(addressBucket("fe80::1%eth0")).toBe("fe80:0:0:0::/64")
    expect(addressBucket("::1")).toBe("0:0:0:0::/64")
    expect(addressBucket("2001:db8:0:1::5")).toBe(addressBucket("2001:db8:0:1:abcd::9"))
    expect(addressBucket("2001:db8:0:1::5")).not.toBe(addressBucket("2001:db8:0:2::5"))
  })

  it("keeps IPv4 addresses, also IPv4-mapped ones", () => {
    expect(addressBucket("203.0.113.7")).toBe("203.0.113.7")
    expect(addressBucket("::ffff:203.0.113.7")).toBe("203.0.113.7")
    expect(addressBucket("::ffff:cb00:7107")).toBe("203.0.113.7")
  })

  it("leaves values that are not addresses unchanged", () => {
    expect(addressBucket("unknown")).toBe("unknown")
    expect(addressBucket("1:2:3")).toBe("1:2:3")
    expect(addressBucket("1::2::3")).toBe("1::2::3")
    expect(addressBucket("gggg::1")).toBe("gggg::1")
  })
})
