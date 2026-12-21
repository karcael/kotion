"use client"

import { createContext, useContext, useEffect, useRef, useState } from "react"
import type { Placement } from "@floating-ui/dom"
import { Check, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Popover } from "./popover"

const MenuContext = createContext<{ close: () => void }>({ close: () => {} })

export interface MenuTriggerProps {
  ref: React.RefObject<HTMLButtonElement | null>
  onClick: (e: React.MouseEvent) => void
  "aria-haspopup": "menu"
  "aria-expanded": boolean
}

interface MenuProps {
  /** Accessible name of the menu. */
  label: string
  /** Renders the button that opens the menu; spread the props onto it. */
  trigger: (props: MenuTriggerProps, open: boolean) => React.ReactNode
  placement?: Placement
  matchWidth?: boolean
  className?: string
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}

/**
 * Dropdown menu: opens from its trigger, moves with the arrow keys, closes
 * on Escape, on a click elsewhere and after an item is chosen.
 */
export function Menu({
  label,
  trigger,
  placement = "bottom-end",
  matchWidth,
  className,
  onOpenChange,
  children,
}: MenuProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const change = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
  }
  const close = () => change(false)

  const items = () =>
    Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(
        '[role^="menuitem"]:not([disabled])'
      ) ?? []
    )

  // Focus the first item once the panel exists.
  useEffect(() => {
    if (open) items()[0]?.focus()
  }, [open])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const list = items()
    if (list.length === 0) return
    const index = list.indexOf(document.activeElement as HTMLElement)
    let next = -1
    if (e.key === "ArrowDown") next = (index + 1) % list.length
    else if (e.key === "ArrowUp") next = (index - 1 + list.length) % list.length
    else if (e.key === "Home") next = 0
    else if (e.key === "End") next = list.length - 1
    else if (e.key === "Tab") {
      close()
      return
    }
    if (next >= 0) {
      e.preventDefault()
      list[next].focus()
    }
  }

  return (
    <>
      {trigger(
        {
          ref: triggerRef,
          onClick: (e) => {
            e.stopPropagation()
            change(!open)
          },
          "aria-haspopup": "menu",
          "aria-expanded": open,
        },
        open
      )}
      {open && (
        <Popover
          anchor={triggerRef}
          panelRef={panelRef}
          onClose={close}
          placement={placement}
          matchWidth={matchWidth}
          role="menu"
          label={label}
          onKeyDown={handleKeyDown}
          className={cn("flex min-w-52 flex-col gap-px p-1", className)}
        >
          <MenuContext.Provider
            value={{
              close: () => {
                close()
                triggerRef.current?.focus()
              },
            }}
          >
            {children}
          </MenuContext.Provider>
        </Popover>
      )}
    </>
  )
}

interface MenuItemProps {
  icon?: LucideIcon
  iconClassName?: string
  tone?: "default" | "danger"
  /** Extra text at the right edge, such as the current value. */
  detail?: string
  disabled?: boolean
  /** Keeps the menu open after the click, for toggles. */
  keepOpen?: boolean
  /** Makes the item a checkbox item and shows a tick when true. */
  checked?: boolean
  onSelect: () => void
  children: React.ReactNode
}

export function MenuItem({
  icon: Icon,
  iconClassName,
  tone = "default",
  detail,
  disabled,
  keepOpen,
  checked,
  onSelect,
  children,
}: MenuItemProps) {
  const { close } = useContext(MenuContext)
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        if (!keepOpen) close()
        onSelect()
      }}
      className={cn(
        "flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11",
        tone === "danger"
          ? "text-danger hover:bg-danger/10 focus-visible:bg-danger/10"
          : "hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06]"
      )}
    >
      {Icon && (
        <Icon className={cn("h-4 w-4 shrink-0", iconClassName)} aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {checked && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
      {detail && <span className="shrink-0 text-muted-foreground">{detail}</span>}
    </button>
  )
}

export function MenuSeparator() {
  return <div role="separator" className="mx-1 my-1 h-px shrink-0 bg-border" />
}

/** Non-interactive line inside a menu, such as the signed-in address. */
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="truncate px-2 py-1.5 text-xs text-muted-foreground">
      {children}
    </div>
  )
}
