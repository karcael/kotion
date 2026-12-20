"use client"

import { useEffect } from "react"
import { Sidebar } from "@/components/sidebar/sidebar"
import { SearchCommand } from "@/components/search-command"
import { ReloginDialog } from "@/components/relogin-dialog"
import { TopBar } from "@/components/top-bar"
import { AccountDialog } from "@/components/account-dialog"
import { cn } from "@/lib/utils"
import {
  CurrentUserProvider,
  type CurrentUser,
} from "@/components/providers/current-user"
import { useSidebar } from "@/stores/use-sidebar"
import { useSession } from "@/stores/use-session"
import { checkSession } from "@/lib/session-check"

const SESSION_CHECK_INTERVAL = 5 * 60 * 1000 // 5 minutes

interface MainLayoutProps {
  user: CurrentUser
  children: React.ReactNode
}

export function MainLayout({ user, children }: MainLayoutProps) {
  const { isOpen, width, isResizing } = useSidebar()
  const sessionExpired = useSession((s) => s.sessionExpired)

  // Keep the expired flag in step with the server: on mount, every few minutes
  // and whenever the tab becomes visible again. The check keeps running while
  // the flag is raised, so signing in from another tab clears it here too
  // (and a different account signing in reloads the tab).
  useEffect(() => {
    useSession.getState().setUserId(user.id)

    checkSession()
    const interval = setInterval(checkSession, SESSION_CHECK_INTERVAL)

    const onVisibility = () => {
      if (document.visibilityState === "visible") checkSession()
    }
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [user.id])

  return (
    <CurrentUserProvider user={user}>
      {/* While the session is expired the app behind the dialog is inert:
          nothing can be focused, clicked or typed into. */}
      <div
        className="flex h-dvh"
        inert={sessionExpired}
        style={{ "--sidebar-w": `${width}px` } as React.CSSProperties}
      >
        <Sidebar user={user} />
        {/* The sidebar pushes the page aside on a desktop only; on a phone it
            is a drawer over the page. */}
        <main
          className={cn(
            "main-content flex min-w-0 flex-1 flex-col",
            !isResizing && "transition-[margin-left] duration-200",
            isOpen && "md:ml-[var(--sidebar-w)]"
          )}
        >
          <TopBar />
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
            {children}
          </div>
          <SearchCommand />
        </main>
      </div>
      <AccountDialog />
      <ReloginDialog />
    </CurrentUserProvider>
  )
}
