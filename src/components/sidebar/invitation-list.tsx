"use client"

import { Button } from "@/components/ui/button"
import { displayTitle } from "@/lib/page-title"
import { useEffect, useState } from "react"
import { Check, X, Mail } from "lucide-react"
import { toast } from "sonner"
import { useSidebar } from "@/stores/use-sidebar"
import { PageIcon } from "@/components/page-icon"
import { backgroundFetch } from "@/lib/background-fetch"

interface Invitation {
  id: string
  email: string
  role: string
  document: { id: string; title: string; icon: string | null }
  inviter: { name: string; email: string }
}

export function InvitationList() {
  const { refresh } = useSidebar()
  const [invitations, setInvitations] = useState<Invitation[]>([])

  const fetchInvitations = async () => {
    try {
      const res = await backgroundFetch("/api/invitations")
      if (res.ok) {
        const data = await res.json()
        setInvitations(data)
      }
    } catch {
      // Ignored: the next poll tries again.
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list on mount, then polls
    fetchInvitations()
    // Check every 30 seconds.
    const interval = setInterval(fetchInvitations, 30000)
    return () => clearInterval(interval)
  }, [])

  const handleRespond = async (id: string, status: "ACCEPTED" | "DECLINED") => {
    try {
      const res = await fetch(`/api/invitations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })

      if (!res.ok) {
        toast.error("Davet yanıtlanamadı.")
        return
      }
      if (status === "ACCEPTED") {
        toast.success("Davet kabul edildi.")
        refresh()
      } else {
        toast.success("Davet reddedildi.")
      }
      fetchInvitations()
    } catch {
      toast.error("Davet yanıtlanamadı.")
    }
  }

  if (invitations.length === 0) return null

  return (
    <div className="pt-2">
      <p className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
        Davetler ({invitations.length})
      </p>
      {invitations.map((inv) => (
        <div key={inv.id} className="mb-1 rounded-md bg-accent-soft px-2.5 py-2">
          <p className="flex items-center gap-1.5 truncate text-[13px] font-medium">
            <PageIcon icon={inv.document.icon} size={14} />
            <span className="truncate">{displayTitle(inv.document.title)}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            Davet eden: {inv.inviter.name}
          </p>
          <div className="mt-2 flex gap-1.5">
            <Button
              variant="primary"
              size="sm"
              icon={Check}
              className="flex-1"
              onClick={() => handleRespond(inv.id, "ACCEPTED")}
            >
              Kabul Et
            </Button>
            <Button
              size="sm"
              icon={X}
              className="flex-1"
              onClick={() => handleRespond(inv.id, "DECLINED")}
            >
              Reddet
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
