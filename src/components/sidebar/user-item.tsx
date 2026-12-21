"use client"

import { ChevronDown, LogOut, Monitor, Moon, Sun, UserRound } from "lucide-react"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { clearAllRecovery } from "@/lib/recovery"
import { flushPendingSaves } from "@/lib/pending-saves"
import { cn } from "@/lib/utils"
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/menu"
import { useAccountDialog } from "@/stores/use-account-dialog"
import { useSidebar } from "@/stores/use-sidebar"
import { sidebarRowClass } from "./parts"

interface UserItemProps {
  user: {
    id: string
    name: string
    email: string
  }
}

export const THEMES = [
  { id: "light", label: "Açık", icon: Sun },
  { id: "dark", label: "Koyu", icon: Moon },
  { id: "system", label: "Sistem", icon: Monitor },
] as const

export function UserItem({ user }: UserItemProps) {
  const { theme, setTheme } = useTheme()
  const openAccount = useAccountDialog((s) => s.open)
  const closeDrawer = useSidebar((s) => s.closeMobile)
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[2]

  const cycleTheme = () => {
    const index = THEMES.findIndex((t) => t.id === current.id)
    setTheme(THEMES[(index + 1) % THEMES.length].id)
  }

  const handleLogout = async () => {
    // Finish pending saves while the session cookie is still valid. Waiting
    // for them also means no response can arrive after the sign out and put a
    // renewed session cookie back.
    await flushPendingSaves()
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" })
      if (!res.ok) throw new Error(`Logout failed with status ${res.status}`)
    } catch (error) {
      console.error("Logout error:", error)
      toast.error("Çıkış yapılamadı. Lütfen tekrar dene.")
      return
    }
    // Leave nothing of this account behind in a shared browser, and load the
    // login page from scratch so no in-memory state survives the sign out.
    clearAllRecovery()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose, see above
    window.location.assign("/login")
  }

  return (
    <Menu
      label="Hesap Menüsü"
      placement="bottom-start"
      matchWidth
      trigger={(props, open) => (
        <button
          {...props}
          type="button"
          className={cn(sidebarRowClass, "min-h-9 font-medium text-sidebar-foreground")}
        >
          <span
            aria-hidden="true"
            className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
          >
            {user.name.charAt(0).toLocaleUpperCase("tr")}
          </span>
          <span className="min-w-0 flex-1 truncate">{user.name}</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      )}
    >
      <MenuLabel>{user.email}</MenuLabel>
      <MenuSeparator />
      <MenuItem
        icon={UserRound}
        onSelect={() => {
          // On a phone the drawer would stay open behind the dialog.
          closeDrawer()
          openAccount()
        }}
      >
        Hesap Ayarları
      </MenuItem>
      <MenuItem icon={current.icon} detail={current.label} keepOpen onSelect={cycleTheme}>
        Tema
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={LogOut} onSelect={handleLogout}>
        Çıkış Yap
      </MenuItem>
    </Menu>
  )
}
