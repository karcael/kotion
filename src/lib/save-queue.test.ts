import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { createSaveQueue, type SaveResult, type SaveStatus } from "./save-queue"

function setup(results: SaveResult[] = []) {
  const saved: string[] = []
  const statuses: SaveStatus[] = []
  const conflicts: string[] = []
  const queue = createSaveQueue<string>({
    debounceMs: 1000,
    retryDelaysMs: [2000, 5000],
    save: async (content) => {
      saved.push(content)
      return results.shift() ?? { ok: true }
    },
    onStatus: (s) => statuses.push(s),
    onConflict: (c) => conflicts.push(c),
  })
  return { queue, saved, statuses, conflicts }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("save queue", () => {
  it("saves the latest content once typing pauses", async () => {
    const { queue, saved, statuses } = setup()
    queue.change("a")
    queue.change("ab")
    expect(saved).toEqual([])
    await vi.advanceTimersByTimeAsync(1000)
    expect(saved).toEqual(["ab"])
    expect(statuses.at(-1)).toBe("saved")
    expect(queue.hasPending()).toBe(false)
  })

  it("reports pending and saving on the way", async () => {
    const { queue, statuses } = setup()
    queue.change("a")
    expect(statuses.at(-1)).toBe("pending")
    await vi.advanceTimersByTimeAsync(1000)
    expect(statuses).toEqual(["pending", "saving", "saved"])
  })

  it("retries a failed save with growing delays and keeps the content", async () => {
    const { queue, saved, statuses } = setup([
      { ok: false, reason: "error" },
      { ok: false, reason: "error" },
      { ok: true },
    ])
    queue.change("a")
    await vi.advanceTimersByTimeAsync(1000)
    expect(statuses.at(-1)).toBe("retrying")
    expect(queue.getPending()).toBe("a")
    await vi.advanceTimersByTimeAsync(2000)
    expect(saved.length).toBe(2)
    await vi.advanceTimersByTimeAsync(5000)
    expect(saved.length).toBe(3)
    expect(statuses.at(-1)).toBe("saved")
  })

  it("saves again when content changed while a save was running", async () => {
    const { queue, saved } = setup()
    let release: (r: SaveResult) => void = () => {}
    const slow = createSaveQueue<string>({
      debounceMs: 1000,
      retryDelaysMs: [2000],
      save: (content) => {
        saved.push(content)
        return new Promise((r) => (release = r))
      },
      onStatus: () => {},
      onConflict: () => {},
    })
    queue.dispose()
    slow.change("a")
    await vi.advanceTimersByTimeAsync(1000)
    slow.change("ab")
    release({ ok: true })
    await vi.advanceTimersByTimeAsync(1000)
    expect(saved).toEqual(["a", "ab"])
  })

  it("never runs two saves at the same time", async () => {
    const saved: string[] = []
    let running = 0
    let maxRunning = 0
    const queue = createSaveQueue<string>({
      debounceMs: 10,
      retryDelaysMs: [10],
      save: async (content) => {
        running++
        maxRunning = Math.max(maxRunning, running)
        await new Promise((r) => setTimeout(r, 50))
        running--
        saved.push(content)
        return { ok: true }
      },
      onStatus: () => {},
      onConflict: () => {},
    })
    queue.change("a")
    await vi.advanceTimersByTimeAsync(15)
    queue.change("b")
    await vi.advanceTimersByTimeAsync(200)
    expect(maxRunning).toBe(1)
    expect(saved).toEqual(["a", "b"])
  })

  it("pauses when the session is gone and continues on resume", async () => {
    const { queue, saved, statuses } = setup([{ ok: false, reason: "unauthorized" }])
    queue.change("a")
    await vi.advanceTimersByTimeAsync(1000)
    expect(statuses.at(-1)).toBe("paused")
    await vi.advanceTimersByTimeAsync(60000)
    expect(saved.length).toBe(1)
    queue.resume()
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toEqual(["a", "a"])
    expect(statuses.at(-1)).toBe("saved")
  })

  it("stops on a conflict and hands the content over", async () => {
    const { queue, saved, statuses, conflicts } = setup([{ ok: false, reason: "conflict" }])
    queue.change("mine")
    await vi.advanceTimersByTimeAsync(1000)
    expect(statuses.at(-1)).toBe("conflict")
    expect(conflicts).toEqual(["mine"])
    await vi.advanceTimersByTimeAsync(60000)
    expect(saved.length).toBe(1)
  })

  it("flush sends pending content immediately and waits for it", async () => {
    const { queue, saved } = setup()
    queue.change("a")
    await queue.flush()
    expect(saved).toEqual(["a"])
    expect(queue.hasPending()).toBe(false)
  })

  it("reset drops pending content", async () => {
    const { queue, saved, statuses } = setup()
    queue.change("a")
    queue.reset()
    await vi.advanceTimersByTimeAsync(5000)
    expect(saved).toEqual([])
    expect(statuses.at(-1)).toBe("saved")
  })
})
