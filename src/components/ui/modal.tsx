"use client"

import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { X, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { IconButton } from "./button"

const toneClass = {
  accent: { badge: "bg-accent-soft", icon: "text-accent" },
  warning: { badge: "bg-amber-500/10", icon: "text-amber-600 dark:text-amber-400" },
  danger: { badge: "bg-danger/10", icon: "text-danger" },
}

const sizeClass = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
}

// "page" sits above the editor's own menus; "top" also covers other dialogs.
const layerClass = { page: "z-[70]", top: "z-[100]" }

// Open dialogs, bottom to top. Only the top one guards focus.
const openPanels: HTMLElement[] = []

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export interface ModalProps {
  /** Prefix for the title and description ids used by aria attributes. */
  id: string
  title: string
  description?: React.ReactNode
  /** Shown as a badge next to the title; used by dialogs that ask a question. */
  icon?: LucideIcon
  tone?: keyof typeof toneClass
  size?: keyof typeof sizeClass
  layer?: keyof typeof layerClass
  /**
   * Called on Escape, on a backdrop click and by the close button. Leave it
   * out for dialogs that must be answered with one of their own buttons.
   */
  onClose?: () => void
  /** When given, the panel is a form and this handles its submit. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void
  /** Element that receives focus on open; defaults to the first control. */
  initialFocus?: React.RefObject<HTMLElement | null>
  /**
   * "top" keeps the dialog near the top of the screen; used by dialogs with a
   * list that grows and shrinks while filtering, so they do not jump.
   */
  placement?: "center" | "top"
  /** Removes the body padding, for dialogs that manage their own layout. */
  flush?: boolean
  className?: string
  children: React.ReactNode
}

/**
 * The one dialog shell of the app: dimmed backdrop, centred panel, focus kept
 * inside while open and handed back to the opener on close.
 */
export function Modal({
  id,
  title,
  description,
  icon: Icon,
  tone = "accent",
  size = "md",
  layer = "page",
  onClose,
  onSubmit,
  initialFocus,
  placement = "center",
  flush,
  className,
  children,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  // Move focus in on open, keep it inside while this is the top dialog and
  // give it back to the opener on close.
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const opener = document.activeElement as HTMLElement | null
    openPanels.push(panel)
    const target =
      initialFocus?.current ??
      panel.querySelector<HTMLElement>("[data-autofocus]") ??
      panel.querySelector<HTMLElement>(FOCUSABLE) ??
      panel
    target.focus()

    const keepFocus = (e: FocusEvent) => {
      if (openPanels[openPanels.length - 1] !== panel) return
      const node = e.target as HTMLElement | null
      // Menus and popovers opened from the dialog render outside the panel.
      if (!node || panel.contains(node) || node.closest("[data-floating]")) return
      panel.focus()
    }
    document.addEventListener("focusin", keepFocus)
    return () => {
      document.removeEventListener("focusin", keepFocus)
      openPanels.splice(openPanels.indexOf(panel), 1)
      if (opener && document.contains(opener)) opener.focus()
    }
    // Runs once per open; a changing initialFocus ref must not steal focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && onClose) {
      // Marks the key as handled for listeners on the document.
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== "Tab") return
    const items = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []
    ).filter((el) => el.offsetParent !== null)
    if (items.length === 0) {
      e.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const header = Icon ? (
    <div className="flex items-start gap-4">
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
          toneClass[tone].badge
        )}
      >
        <Icon className={cn("h-5 w-5", toneClass[tone].icon)} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 id={`${id}-title`} className="text-base font-semibold">
          {title}
        </h2>
        {description && (
          <p
            id={`${id}-description`}
            className="mt-1.5 text-sm leading-relaxed text-muted-foreground"
          >
            {description}
          </p>
        )}
      </div>
    </div>
  ) : (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        {description && (
          <p
            id={`${id}-description`}
            className="mt-1 text-sm leading-relaxed text-muted-foreground"
          >
            {description}
          </p>
        )}
      </div>
      {onClose && (
        <IconButton label="Kapat" icon={X} onClick={onClose} className="-mr-2 -mt-1" />
      )}
    </div>
  )

  const body = (
    <>
      <div className={flush ? "px-6 pb-4 pt-5" : "mb-5"}>{header}</div>
      {children}
    </>
  )

  const panelClass = cn(
    "animate-scale-in relative z-10 flex max-h-full w-full flex-col overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl outline-none",
    sizeClass[size],
    placement === "top" && "self-start sm:mt-[12vh] sm:max-h-[calc(100%-12vh)]",
    !flush && "p-6",
    className
  )

  if (typeof document === "undefined") return null

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 flex items-center justify-center p-4",
        layerClass[layer]
      )}
      onKeyDown={handleKeyDown}
    >
      <div
        className="fixed inset-0 bg-black/55"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        tabIndex={-1}
        className={panelClass}
      >
        {onSubmit ? (
          <form onSubmit={onSubmit} className="contents">
            {body}
          </form>
        ) : (
          body
        )}
      </div>
    </div>,
    document.body
  )
}

/** Right-aligned button row at the bottom of a dialog. */
export function ModalActions({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("mt-6 flex flex-wrap justify-end gap-2", className)}>
      {children}
    </div>
  )
}
