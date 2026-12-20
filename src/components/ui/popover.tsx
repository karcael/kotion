"use client"

import { useEffect, useLayoutEffect, useRef } from "react"
import { createPortal } from "react-dom"
import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size,
  type Placement,
} from "@floating-ui/dom"
import { cn } from "@/lib/utils"

export interface PopoverProps {
  /** The element the panel is attached to. */
  anchor: React.RefObject<HTMLElement | null>
  onClose: () => void
  placement?: Placement
  /** Makes the panel as wide as the anchor. */
  matchWidth?: boolean
  role?: "menu" | "dialog" | "listbox"
  label?: string
  className?: string
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void
  panelRef?: React.RefObject<HTMLDivElement | null>
  children: React.ReactNode
}

/**
 * Floating panel attached to an anchor. It renders at the top of the page so
 * no scrolling or clipped container can cut it off, follows the anchor while
 * the page scrolls, and closes on Escape or a click elsewhere.
 */
export function Popover({
  anchor,
  onClose,
  placement = "bottom-start",
  matchWidth,
  role,
  label,
  className,
  onKeyDown,
  panelRef,
  children,
}: PopoverProps) {
  const ownRef = useRef<HTMLDivElement>(null)
  const ref = panelRef ?? ownRef

  useLayoutEffect(() => {
    const anchorEl = anchor.current
    const panel = ref.current
    if (!anchorEl || !panel) return
    return autoUpdate(anchorEl, panel, () => {
      computePosition(anchorEl, panel, {
        strategy: "fixed",
        placement,
        middleware: [
          offset(4),
          flip({ padding: 8 }),
          shift({ padding: 8 }),
          size({
            padding: 8,
            apply({ availableHeight, rects }) {
              panel.style.maxHeight = `${Math.max(120, availableHeight)}px`
              if (matchWidth) panel.style.width = `${rects.reference.width}px`
            },
          }),
        ],
      }).then(({ x, y }) => {
        panel.style.left = `${x}px`
        panel.style.top = `${y}px`
        panel.style.opacity = "1"
      })
    })
  }, [anchor, ref, placement, matchWidth])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (ref.current?.contains(target) || anchor.current?.contains(target)) return
      onClose()
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    return () => document.removeEventListener("pointerdown", onPointerDown, true)
  }, [anchor, ref, onClose])

  if (typeof document === "undefined") return null

  return createPortal(
    <div
      ref={ref}
      data-floating=""
      role={role}
      aria-label={label}
      tabIndex={-1}
      // Transparent, not hidden, until placed: a hidden element cannot take
      // focus, and the menu focuses its first item right after mounting.
      style={{ position: "fixed", left: 0, top: 0, opacity: 0 }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          // Marks the key as handled for listeners on the document.
          e.preventDefault()
          e.stopPropagation()
          onClose()
          anchor.current?.focus()
          return
        }
        onKeyDown?.(e)
      }}
      className={cn(
        "animate-fade-in z-[90] overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground shadow-xl outline-none",
        className
      )}
    >
      {children}
    </div>,
    document.body
  )
}
