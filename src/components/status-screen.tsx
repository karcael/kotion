import type { LucideIcon } from "lucide-react"

interface StatusScreenProps {
  icon: LucideIcon
  title: string
  description: string
  /** Buttons or links shown under the description. */
  children?: React.ReactNode
}

/**
 * Full-area message for states where the requested content cannot be shown:
 * page not found, no access, load failure, unexpected error.
 */
export function StatusScreen({
  icon: Icon,
  title,
  description,
  children,
}: StatusScreenProps) {
  return (
    <div className="flex h-full min-h-[60vh] items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-foreground/5">
          <Icon className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        {children && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {children}
          </div>
        )}
      </div>
    </div>
  )
}

/** Shared styles for the actions rendered inside a StatusScreen. */
export const statusActionClass = {
  primary:
    "inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-all hover:brightness-110 active:scale-[0.98]",
  secondary:
    "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground",
}
