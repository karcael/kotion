"use client"

import { useEffect } from "react"
import { Sidebar } from "@/components/sidebar/sidebar"
import { SearchCommand } from "@/components/search-command"
import { ReloginDialog } from "@/components/relogin-dialog"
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
      <div className="flex h-screen" inert={sessionExpired}>
        <Sidebar user={user} />
        <main
          className={`main-content flex-1 overflow-x-hidden overflow-y-auto ${
            isResizing ? "" : "transition-[margin-left] duration-200"
          }`}
          style={{ marginLeft: isOpen ? `${width}px` : 0 }}
        >
          <SearchCommand />
          {children}
        </main>
      </div>
      <ReloginDialog />
    </CurrentUserProvider>
  )
}
