// Registry of "send what you have not saved yet" callbacks. An open document
// registers one; code that is about to end the session on purpose (sign out)
// awaits them all first, so no save is still in flight when the cookie goes.

type SaveFlusher = () => Promise<void>

const flushers = new Set<SaveFlusher>()

/** Registers a flusher and returns the function that unregisters it. */
export function registerSaveFlusher(flusher: SaveFlusher): () => void {
  flushers.add(flusher)
  return () => {
    flushers.delete(flusher)
  }
}

/**
 * Runs every registered flusher and waits for all of them. A failing flusher
 * does not reject: the caller cannot do anything about a save that failed.
 */
export async function flushPendingSaves(): Promise<void> {
  await Promise.allSettled([...flushers].map((flush) => flush()))
}
