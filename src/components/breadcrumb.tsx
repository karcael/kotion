"use client"

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { displayTitle } from "@/lib/page-title"

interface Crumb {
  id: string
  title: string
  icon: string | null
}

interface BreadcrumbProps {
  ancestors: Crumb[]
  current: { title: string }
}

const linkClass =
  "truncate rounded px-1 py-0.5 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"

/**
 * Where the open page sits in the tree. A desktop shows the whole trail; a
 * phone shows the parent above the page title.
 */
export function Breadcrumb({ ancestors, current }: BreadcrumbProps) {
  // Collapse the middle when the trail is long: root, …, last ancestor.
  let shown = ancestors
  let collapsed = false
  if (ancestors.length > 3) {
    shown = [ancestors[0], ancestors[ancestors.length - 1]]
    collapsed = true
  }
  const parent = ancestors[ancestors.length - 1]
  const title = displayTitle(current.title)

  return (
    <nav aria-label="Sayfa Yolu" className="min-w-0 px-1">
      <div className="min-w-0 md:hidden">
        {parent && (
          <Link
            href={`/documents/${parent.id}`}
            className="block truncate text-xs leading-tight text-muted-foreground"
          >
            {displayTitle(parent.title)}
          </Link>
        )}
        <p className="truncate text-[15px] font-semibold leading-tight">{title}</p>
      </div>

      <ol className="hidden min-w-0 items-center gap-0.5 text-sm text-muted-foreground md:flex">
        {shown.map((crumb, i) => (
          <li key={crumb.id} className="flex min-w-0 items-center gap-0.5">
            {collapsed && i === 1 && (
              <>
                <span className="px-1">…</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </>
            )}
            <Link href={`/documents/${crumb.id}`} className={`${linkClass} max-w-40`}>
              {displayTitle(crumb.title)}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </li>
        ))}
        <li aria-current="page" className="max-w-64 truncate px-1 text-foreground">
          {title}
        </li>
      </ol>
    </nav>
  )
}
