// Saves editor content with a debounce, one request at a time, and keeps
// trying until the server has it. Pure logic: the actual request and the UI
// are supplied by the caller, so the behaviour is covered by unit tests.

export type SaveStatus =
  | "saved" //     nothing waiting; the server has the latest content
  | "pending" //   content changed, waiting for typing to pause
  | "saving" //    a request is on its way
  | "retrying" //  the last request failed; another attempt is scheduled
  | "paused" //    the session is gone; waits for resume()
  | "conflict" //  the server holds a newer version; needs a decision

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: "conflict" | "unauthorized" | "error" }

interface SaveQueueOptions<T> {
  save: (content: T) => Promise<SaveResult>
  debounceMs: number
  /** Waits between retries; the last value repeats. */
  retryDelaysMs: number[]
  onStatus: (status: SaveStatus) => void
  /** Called once when a save is refused because the server version is newer. */
  onConflict: (content: T) => void
}

export interface SaveQueue<T> {
  /** New local content. */
  change(content: T): void
  /** Sends pending content now and waits for that attempt to finish. */
  flush(): Promise<void>
  /** Tries again after a pause (the session is back). */
  resume(): void
  /** Forgets pending content: the editor now shows what the server holds. */
  reset(): void
  hasPending(): boolean
  getPending(): T | null
  dispose(): void
}

const NOTHING = Symbol("nothing")

export function createSaveQueue<T>(options: SaveQueueOptions<T>): SaveQueue<T> {
  const { save, debounceMs, retryDelaysMs, onStatus, onConflict } = options

  let pending: T | typeof NOTHING = NOTHING
  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight: Promise<void> | null = null
  let blocked: "paused" | "conflict" | null = null
  let failures = 0
  let disposed = false
  let status: SaveStatus = "saved"

  const setStatus = (next: SaveStatus) => {
    if (next === status || disposed) return
    status = next
    onStatus(next)
  }

  const clearTimer = () => {
    if (timer) clearTimeout(timer)
    timer = null
  }

  const schedule = (ms: number) => {
    clearTimer()
    timer = setTimeout(() => {
      timer = null
      void run()
    }, ms)
  }

  function run(): Promise<void> {
    if (inFlight) return inFlight
    if (pending === NOTHING || blocked || disposed) return Promise.resolve()

    const content = pending
    setStatus("saving")

    inFlight = (async () => {
      let result: SaveResult
      try {
        result = await save(content)
      } catch {
        result = { ok: false, reason: "error" }
      }
      inFlight = null
      if (disposed) return

      if (result.ok) {
        failures = 0
        if (pending === content) {
          pending = NOTHING
          setStatus("saved")
        } else if (pending !== NOTHING) {
          // Typed during the save: send the newer content after a short pause.
          setStatus("pending")
          if (!timer) schedule(debounceMs)
        }
        return
      }

      if (result.reason === "conflict") {
        blocked = "conflict"
        clearTimer()
        setStatus("conflict")
        if (pending !== NOTHING) onConflict(pending)
        return
      }

      if (result.reason === "unauthorized") {
        blocked = "paused"
        clearTimer()
        setStatus("paused")
        return
      }

      const delay =
        retryDelaysMs[Math.min(failures, retryDelaysMs.length - 1)] ?? debounceMs
      failures++
      setStatus("retrying")
      schedule(delay)
    })()

    return inFlight
  }

  return {
    change(content) {
      if (disposed) return
      pending = content
      if (blocked) return
      if (!inFlight) setStatus("pending")
      schedule(debounceMs)
    },

    async flush() {
      clearTimer()
      // Wait for a running save, then send whatever is still pending once.
      if (inFlight) await inFlight
      await run()
    },

    resume() {
      if (blocked !== "paused") return
      blocked = null
      void run()
    },

    reset() {
      pending = NOTHING
      blocked = null
      failures = 0
      clearTimer()
      setStatus("saved")
    },

    hasPending: () => pending !== NOTHING,
    getPending: () => (pending === NOTHING ? null : pending),

    dispose() {
      disposed = true
      clearTimer()
    },
  }
}
