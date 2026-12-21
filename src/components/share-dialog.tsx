"use client"

import { useEffect, useState } from "react"
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Globe,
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
import { Switch } from "@/components/ui/switch"
import { toPublicLinkState, type PublicLinkState } from "@/components/public-link-badge"
import { cn } from "@/lib/utils"

type Role = "EDITOR" | "VIEWER"

interface ShareDialogProps {
  documentId: string
  onClose: () => void
  /** Told when the public link is switched on or off (owner's indicator). */
  onPublicChange?: (enabled: boolean) => void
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

const PUBLIC_LINK_ERROR = "Herkese açık bağlantı değiştirilemedi."

/** "21 Aralık 2026 08:30", or null for a missing or broken date. */
function formatSince(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/**
 * Herkese Açık Bağlantı: the owner switches a read-only link for people
 * without an account on and off. Switching off deletes the address for good
 * (asked first); switching on again creates a new one.
 */
function PublicLinkSection({
  documentId,
  onChange,
  requestConfirm,
}: {
  documentId: string
  onChange?: (enabled: boolean) => void
  requestConfirm: (action: ConfirmAction) => void
}) {
  const [state, setState] = useState<PublicLinkState | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  // Only the owner of the tree manages the link; anyone else sees nothing.
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const endpoint = `/api/documents/${documentId}/public-link`

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch(endpoint)
        if (res.status === 403 || res.status === 404) {
          if (!cancelled) setHidden(true)
          return
        }
        if (!res.ok) throw new Error(`Public link request failed with status ${res.status}`)
        const parsed = toPublicLinkState(await res.json())
        if (!parsed) throw new Error("Unexpected public link answer")
        if (!cancelled) setState(parsed)
      } catch (error) {
        console.error("Failed to load the public link:", error)
        if (!cancelled) setLoadFailed(true)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [endpoint])

  const change = async (method: "POST" | "DELETE", success: string) => {
    setBusy(true)
    try {
      const res = await fetch(endpoint, { method })
      const data: unknown = await res.json().catch(() => null)
      const parsed = res.ok ? toPublicLinkState(data) : null
      if (!parsed) {
        const message =
          data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
            ? (data as { error: string }).error
            : PUBLIC_LINK_ERROR
        toast.error(message)
        return
      }
      setState(parsed)
      setCopied(false)
      onChange?.(parsed.enabled)
      toast.success(success)
    } catch {
      toast.error(PUBLIC_LINK_ERROR)
    } finally {
      setBusy(false)
    }
  }

  const onToggle = (next: boolean) => {
    if (busy) return
    if (next) {
      void change("POST", "Herkese açık bağlantı oluşturuldu.")
      return
    }
    requestConfirm({
      message:
        "Bağlantıyı kapatırsan şu anki adres bir daha çalışmaz. Yeniden açarsan yeni bir adres oluşturulur.",
      confirmLabel: "Bağlantıyı Kapat",
      action: () => change("DELETE", "Herkese açık bağlantı kapatıldı."),
    })
  }

  const copy = async () => {
    if (!state?.url) return
    try {
      await navigator.clipboard.writeText(state.url)
      setCopied(true)
      toast.success("Bağlantı kopyalandı.")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Bağlantı kopyalanamadı. Adresi seçip kendin kopyala.")
    }
  }

  const since = formatSince(state?.since ?? null)

  if (hidden) return null

  return (
    <section className="border-t border-border px-6 py-4" aria-busy={state === null && !loadFailed}>
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
        >
          <Globe className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="share-public-link-title" className="text-[13px] font-medium">
            Herkese Açık Bağlantı
          </h3>
          <p id="share-public-link-hint" className="mt-0.5 text-xs text-muted-foreground">
            Bağlantıyı bilen herkes bu sayfayı giriş yapmadan okuyabilir. Alt sayfalar dahil
            değildir.
          </p>
        </div>
        <Switch
          checked={state?.enabled === true}
          onCheckedChange={onToggle}
          disabled={state === null || busy}
          aria-labelledby="share-public-link-title"
          aria-describedby="share-public-link-hint"
          aria-busy={busy || undefined}
          className="mt-1"
        />
      </div>

      {loadFailed && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Bağlantı bilgisi yüklenemedi.
        </p>
      )}

      {state?.enabled && (
        <div className="mt-3 flex flex-col gap-2">
          {state.url && (
            <div className="flex gap-2">
              <Input
                readOnly
                value={state.url}
                aria-label="Herkese Açık Bağlantı Adresi"
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 text-[13px]"
              />
              <Button icon={copied ? Check : Copy} onClick={() => void copy()}>
                Kopyala
              </Button>
            </div>
          )}
          {since && (
            <p className="text-xs text-muted-foreground">{since} tarihinden beri açık.</p>
          )}
        </div>
      )}
    </section>
  )
}

export function ShareDialog({ documentId, onClose, onPublicChange }: ShareDialogProps) {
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

        <PublicLinkSection
          documentId={documentId}
          onChange={onPublicChange}
          requestConfirm={setConfirmAction}
        />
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
