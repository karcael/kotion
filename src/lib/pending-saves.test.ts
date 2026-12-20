import { describe, it, expect } from "vitest"
import { flushPendingSaves, registerSaveFlusher } from "./pending-saves"

describe("pending saves registry", () => {
  it("waits for every registered flusher", async () => {
    const done: string[] = []
    const offA = registerSaveFlusher(async () => {
      await new Promise((r) => setTimeout(r, 5))
      done.push("a")
    })
    const offB = registerSaveFlusher(async () => {
      done.push("b")
    })

    await flushPendingSaves()

    expect(done.sort()).toEqual(["a", "b"])
    offA()
    offB()
  })

  it("does not call a flusher after it was unregistered", async () => {
    let calls = 0
    const off = registerSaveFlusher(async () => {
      calls++
    })
    off()

    await flushPendingSaves()

    expect(calls).toBe(0)
  })

  it("still resolves when a flusher fails", async () => {
    const off = registerSaveFlusher(async () => {
      throw new Error("network down")
    })

    await expect(flushPendingSaves()).resolves.toBeUndefined()
    off()
  })
})
