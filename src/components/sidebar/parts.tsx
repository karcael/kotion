import { cn } from "@/lib/utils"

/** Look of a single-line row in the sidebar (search, new page, trash). */
export const sidebarRowClass =
  "flex min-h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground pointer-coarse:min-h-11"

export function SectionLabel({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <p
      className={cn(
        "px-2 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
        className
      )}
    >
      {children}
    </p>
  )
}
