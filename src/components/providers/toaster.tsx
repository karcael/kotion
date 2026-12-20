"use client"

import { Toaster as SonnerToaster } from "sonner"
import { useTheme } from "next-themes"

/** Notifications that follow the app theme instead of always being light. */
export function Toaster() {
  const { resolvedTheme } = useTheme()
  return (
    <SonnerToaster
      position="bottom-center"
      theme={resolvedTheme === "dark" ? "dark" : "light"}
    />
  )
}
