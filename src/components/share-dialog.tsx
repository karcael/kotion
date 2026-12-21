"use client"

import { useEffect, useState } from "react"
import {
  AlertCircle,
  ChevronDown,
  Eye,
  Loader2,
  Mail,
  Pencil,
  Trash2,
  UserPlus,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { ConfirmModal } from "@/components/confirm-modal"
import { Modal } from "@/components/ui/modal"
import { Button, IconButton } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Menu, MenuItem } from "@/components/ui/menu"
import { cn } from "@/lib/utils"

type Role = "EDITOR" | "VIEWER"

interface ShareDialogProps {
  documentId: string
  onClose: () => void
}

interface CollaboratorInfo {
  id: string
  userId: string
  name: string
  email: string
  role: Role
}

interface PendingInvitation {
  id: string
  email: string
  role: Role
  status: string
}

interface ConfirmAction {
  message: string
  confirmLabel: string
  action: () => Promise<void>
}

const ROLES: Record<Role, { label: string; description: string; icon: LucideIcon }> = {
  EDITOR: {
    label: "Düzenleyici",
    description: "Görüntüleyebilir ve düzenleyebilir.",
    icon: Pencil,
  },
  VIEWER: {
    label: "Görüntüleyici",
    description: "Sadece görüntüleyebilir.",
    icon: Eye,
  },
}

const ROLE_ORDER: Role[] = ["EDITOR", "VIEWER"]

const dangerIconClass = "text-danger hover:bg-danger/10 hover:text-danger"

function RoleSelect({
  value,
  onChange,
}: {
  value: Role
  onChange: (role: Role) => void
}) {
  const selected = ROLES[value]

  return (
    <Menu
      label="Rol Seç"
      className="w-64"
      trigger={(props, open) => (
        <Button {...props} icon={selected.icon} aria-label={`Rol: ${selected.label}`}>
          {selected.label}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </Button>
      )}
    >
      {ROLE_ORDER.map((role) => {
        const option = ROLES[role]
        return (
          <MenuItem
            key={role}
            icon={option.icon}
            iconClassName={role === value ? "text-accent" : "text-muted-foreground"}
            onSelect={() => onChange(role)}
          >
            <span className="block py-1">
              <span className="block font-medium">{option.label}</span>
              <span className="block whitespace-normal text-xs text-muted-foreground">
                {option.description}
              </span>
            </span>
          </MenuItem>
        )
      })}
    </Menu>
  )
}

function RoleBadge({ role }: { role: Role }) {
  const { label, icon: Icon } = ROLES[role]
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  )
}

export function ShareDialog({ documentId, onClose }: ShareDialogProps) {
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<Role>("EDITOR")
  const [sending, setSending] = useState(false)
  const [collaborators, setCollaborators] = useState<CollaboratorInfo[]>([])
  const [pending, setPending] = useState<PendingInvitation[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null)

  const fetchCollaborators = async () => {
    try {
      const res = await fetch(`/api/documents/${documentId}/collaborators`)
      if (!res.ok) {
        throw new Error(`Collaborators request failed with status ${res.status}`)
      }
      const data = await res.json()
      setCollaborators(Array.isArray(data?.collaborators) ? data.collaborators : [])
      setPending(Array.isArray(data?.pendingInvitations) ? data.pendingInvitations : [])
      setLoadFailed(false)
    } catch (error) {
      console.error("Failed to fetch collaborators:", error)
      setLoadFailed(true)
      toast.error("Paylaşım bilgileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list for this page
    fetchCollaborators()
    // fetchCollaborators is re-created on every render; only a new page reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId])

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    if (!address || sending) return

    setSending(true)
    try {
      const res = await fetch("/api/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, email: address, role }),
      })

      const data = await res.json().catch(() => null)

      if (!res.ok) {
        toast.error(data?.error || "Davet gönderilemedi.")
        return
      }

      toast.success(`${address} adresine davet gönderildi.`)
      setEmail("")
      fetchCollaborators()
    } catch {
      toast.error("Davet gönderilemedi.")
    } finally {
      setSending(false)
    }
  }

  const handleRemove = (userId: string, name: string) => {
    setConfirmAction({
      message: `${name} adlı kişiyi bu sayfadan kaldırmak istediğine emin misin?`,
      confirmLabel: "Kaldır",
      action: async () => {
        try {
          const res = await fetch(
            `/api/documents/${documentId}/collaborators?userId=${userId}`,
            { method: "DELETE" }
          )
          if (!res.ok) {
            toast.error("Kişi kaldırılamadı.")
            return
          }
          toast.success(`${name} kaldırıldı.`)
          fetchCollaborators()
        } catch {
          toast.error("Kişi kaldırılamadı.")
        }
      },
    })
  }

  const handleCancelInvitation = (invitationId: string, invEmail: string) => {
    setConfirmAction({
      message: `${invEmail} adresine gönderilen daveti iptal etmek istediğine emin misin?`,
      confirmLabel: "Daveti İptal Et",
      action: async () => {
        try {
          const res = await fetch(`/api/invitations/${invitationId}`, {
            method: "DELETE",
          })
          if (!res.ok) {
            toast.error("Davet iptal edilemedi.")
            return
          }
          toast.success(`${invEmail} adresine gönderilen davet iptal edildi.`)
          fetchCollaborators()
        } catch {
          toast.error("Davet iptal edilemedi.")
        }
      },
    })
  }

  // The confirmation closes as soon as it is answered; the outcome is told
  // by a toast, and a second click cannot send the request twice.
  const handleConfirm = () => {
    if (!confirmAction) return
    setConfirmAction(null)
    confirmAction.action()
  }

  let list: React.ReactNode
  if (loading) {
    list = (
      <div className="flex flex-col gap-2" aria-hidden="true">
        {[...Array(2)].map((_, i) => (
          <div key={i} className="h-10 animate-pulse rounded-md bg-foreground/5" />
        ))}
      </div>
    )
  } else if (collaborators.length === 0 && pending.length === 0) {
    list = loadFailed ? (
      <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
        Paylaşım bilgileri yüklenemedi.
      </p>
    ) : (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Henüz kimseyle paylaşılmadı.
      </p>
    )
  } else {
    list = (
      <ul className="flex flex-col gap-px">
        {collaborators.map((collab) => (
          <li key={collab.id} className="flex items-center gap-3 rounded-md px-3 py-2">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
            >
              {collab.name.charAt(0).toLocaleUpperCase("tr")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{collab.name}</p>
              <p className="truncate text-xs text-muted-foreground">{collab.email}</p>
            </div>
            <RoleBadge role={collab.role} />
            <IconButton
              label="Kişiyi Kaldır"
              icon={Trash2}
              size="sm"
              onClick={() => handleRemove(collab.userId, collab.name)}
              className={dangerIconClass}
            />
          </li>
        ))}

        {pending.map((inv) => (
          <li key={inv.id} className="flex items-center gap-3 rounded-md px-3 py-2">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
            >
              <Mail className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px]">{inv.email}</p>
              <p className="text-xs text-muted-foreground">Davet bekleniyor...</p>
            </div>
            <RoleBadge role={inv.role} />
            <IconButton
              label="Daveti İptal Et"
              icon={Trash2}
              size="sm"
              onClick={() => handleCancelInvitation(inv.id, inv.email)}
              className={dangerIconClass}
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <Modal id="share" title="Sayfayı Paylaş" onClose={onClose} flush>
        <form onSubmit={handleInvite} className="flex flex-col gap-3 px-6 pb-5">
          <div className="flex gap-2">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-posta adresi"
              aria-label="E-posta Adresi"
              required
              data-autofocus=""
              className="min-w-0 flex-1"
            />
            <RoleSelect value={role} onChange={setRole} />
          </div>
          <Button
            type="submit"
            variant="primary"
            icon={sending ? undefined : UserPlus}
            disabled={sending || !email.trim()}
            className="w-full"
          >
            {sending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Gönderiliyor...
              </>
            ) : (
              "Davet Gönder"
            )}
          </Button>
        </form>

        <div
          className="max-h-64 overflow-y-auto border-t border-border px-3 py-3"
          aria-busy={loading}
        >
          {list}
        </div>
      </Modal>

      {/* Rendered beside the share dialog, not inside it, so its Escape and
          clicks never reach the dialog underneath. */}
      {confirmAction && (
        <ConfirmModal
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </>
  )
}
