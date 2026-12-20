import { forwardRef } from "react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const variantClass = {
  primary: "bg-accent text-accent-foreground hover:brightness-110",
  secondary:
    "border border-input bg-background text-foreground hover:bg-foreground/5",
  ghost: "text-foreground hover:bg-foreground/[0.06]",
  soft: "bg-accent-soft font-semibold text-accent hover:brightness-95",
  danger: "bg-destructive text-destructive-foreground hover:brightness-110",
  "danger-outline": "border border-danger text-danger hover:bg-danger/10",
}

const sizeClass = {
  sm: "h-8 px-2.5 text-[13px]",
  md: "h-9 px-3.5 text-sm",
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variantClass
  size?: keyof typeof sizeClass
  icon?: LucideIcon
}

/** Text button. Every button in the app outside the editor content uses it. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { variant = "secondary", size = "md", icon: Icon, className, children, ...rest },
    ref
  ) {
    return (
      <button
        ref={ref}
        type="button"
        {...rest}
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
          variantClass[variant],
          sizeClass[size],
          className
        )}
      >
        {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
        {children}
      </button>
    )
  }
)

const iconSizeClass = {
  xs: "h-6 w-6",
  sm: "h-7 w-7",
  md: "h-8 w-8",
}

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** Accessible name; also shown as the tooltip. */
  label: string
  icon: LucideIcon
  size?: keyof typeof iconSizeClass
  iconClassName?: string
}

/**
 * Icon-only button. The label is mandatory so the control always has a name,
 * and on touch screens the hit area grows to 44 pixels.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { label, icon: Icon, size = "md", className, iconClassName, ...rest },
    ref
  ) {
    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        title={label}
        {...rest}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:w-11",
          iconSizeClass[size],
          className
        )}
      >
        <Icon className={cn("h-4 w-4", iconClassName)} aria-hidden="true" />
      </button>
    )
  }
)
