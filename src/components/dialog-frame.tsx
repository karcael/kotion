import type { LucideIcon } from "lucide-react"

const toneClass = {
  warning: { badge: "bg-amber-500/10", icon: "text-amber-500" },
  accent: { badge: "bg-accent/10", icon: "text-accent" },
}

const sizeClass = { md: "max-w-md", lg: "max-w-lg" }

// "page" sits above the editor's own menus; "top" also covers other dialogs.
const layerClass = { page: "z-[70]", top: "z-[100]" }

interface DialogFrameProps {
  /** Prefix for the title and description ids used by aria attributes. */
  id: string
  icon: LucideIcon
  tone?: keyof typeof toneClass
  size?: keyof typeof sizeClass
  layer?: keyof typeof layerClass
  title: string
  description: React.ReactNode
  /** When given, the panel is a form and this handles its submit. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void
  children: React.ReactNode
}

/**
 * Shell for dialogs that require a decision: dimmed backdrop, centred panel,
 * icon, title and description. It has no Escape or backdrop dismissal; the
 * caller renders the buttons that close it.
 */
export function DialogFrame({
  id,
  icon: Icon,
  tone = "accent",
  size = "md",
  layer = "page",
  title,
  description,
  onSubmit,
  children,
}: DialogFrameProps) {
  const panelClass = `animate-scale-in relative z-10 w-full ${sizeClass[size]} rounded-2xl border border-border/50 bg-popover p-6 shadow-2xl`

  const content = (
    <>
      <div className="mb-5 flex items-start gap-4">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${toneClass[tone].badge}`}
        >
          <Icon className={`h-6 w-6 ${toneClass[tone].icon}`} aria-hidden="true" />
        </div>
        <div>
          <h2 id={`${id}-title`} className="text-base font-semibold">
            {title}
          </h2>
          <p
            id={`${id}-description`}
            className="mt-2 text-sm leading-relaxed text-muted-foreground"
          >
            {description}
          </p>
        </div>
      </div>
      {children}
    </>
  )

  return (
    <div
      className={`fixed inset-0 ${layerClass[layer]} flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
    >
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
      {onSubmit ? (
        <form onSubmit={onSubmit} className={panelClass}>
          {content}
        </form>
      ) : (
        <div className={panelClass}>{content}</div>
      )}
    </div>
  )
}
