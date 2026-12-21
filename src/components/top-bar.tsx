"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { ChevronsRight, MenuIcon } from "lucide-react"
import { useSidebar } from "@/stores/use-sidebar"
import { IconButton } from "@/components/ui/button"

const SLOT_ID = { start: "top-bar-start", end: "top-bar-end" }

/**
 * Bar above every page. It always holds the control that opens the
 * navigation; the page fills the rest through TopBarSlot.
 */
export function TopBar() {
  const isOpen = useSidebar((s) => s.isOpen)
  const open = useSidebar((s) => s.open)
  const openMobile = useSidebar((s) => s.openMobile)

  return (
    <header className="flex h-[52px] shrink-0 items-center gap-1 border-b border-border px-1 md:h-12 md:border-b-0 md:px-3">
      <IconButton
        label="Menüyü Aç"
        icon={MenuIcon}
        onClick={openMobile}
        className="h-11 w-11 text-foreground md:hidden"
        iconClassName="h-5 w-5"
      />
      {!isOpen && (
        <IconButton
          label="Kenar Çubuğunu Aç"
          icon={ChevronsRight}
          onClick={open}
          className="max-md:hidden"
        />
      )}
      <div id={SLOT_ID.start} className="flex min-w-0 flex-1 items-center" />
      <div id={SLOT_ID.end} className="flex shrink-0 items-center gap-1" />
    </header>
  )
}

/** Renders its children into the start or end of the top bar. */
export function TopBarSlot({
  side,
  children,
}: {
  side: keyof typeof SLOT_ID
  children: React.ReactNode
}) {
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the slot only exists in the DOM after mount
    setTarget(document.getElementById(SLOT_ID[side]))
  }, [side])

  return target ? createPortal(children, target) : null
}
