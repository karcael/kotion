"use client"

import { useSyncExternalStore } from "react"

const noSubscription = () => () => {}

/**
 * The shortcut that opens search, written for the user's platform: "⌘K" on
 * Apple devices, "Ctrl K" elsewhere. It is null while the server renders and
 * during hydration, so the first client render matches the server markup.
 */
export function useSearchShortcutLabel(): string | null {
  return useSyncExternalStore(
    noSubscription,
    () => (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"),
    () => null
  )
}
