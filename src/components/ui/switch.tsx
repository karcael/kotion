import { forwardRef } from "react"
import { cn } from "@/lib/utils"

export interface SwitchProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

/**
 * On and off switch. A button with role="switch", so Space and Enter toggle
 * it and screen readers announce its state. Give it a name with aria-label
 * or aria-labelledby.
 */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  { checked, onCheckedChange, className, onClick, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      {...rest}
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented) onCheckedChange(!checked)
      }}
      className={cn(
        // The after element widens the hit area to 44 pixels for touch.
        "relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full after:absolute after:-inset-2.5 border border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60",
        checked ? "bg-accent" : "bg-foreground/20",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-sm transition-transform",
          checked ? "translate-x-4" : "translate-x-0"
        )}
      />
    </button>
  )
})
