"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { LogOut, Monitor, Smartphone } from "lucide-react"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { ConfirmModal } from "@/components/confirm-modal"
import { useCurrentUser } from "@/components/providers/current-user"
import { THEMES } from "@/components/sidebar/user-item"
import { useAccountDialog } from "@/stores/use-account-dialog"
import { cn } from "@/lib/utils"
import { PASSWORD_MIN_LENGTH } from "@/lib/validation"
import { formatRelativeTime } from "@/lib/format-relative-time"
import { flushPendingSaves } from "@/lib/pending-saves"
import { clearAllRecovery } from "@/lib/recovery"
import { reportUnauthorized } from "@/lib/session-check"

interface SessionRow {
  id: string
  label: string
  lastSeenAt: string
  current: boolean
}

async function errorOf(res: Response, fallback: string) {
  const body = await res.json().catch(() => null)
  return typeof body?.error === "string" ? body.error : fallback
}

const sectionClass = "flex flex-col gap-3.5 border-t border-border px-6 py-5"
const headingClass = "text-[15px] font-semibold"

/** The account settings dialog; opened from the user menu. */
export function AccountDialog() {
  const isOpen = useAccountDialog((s) => s.isOpen)
  const close = useAccountDialog((s) => s.close)
  if (!isOpen) return null
  return <AccountSettings onClose={close} />
}

function AccountSettings({ onClose }: { onClose: () => void }) {
  return (
    <Modal id="account" title="Hesap Ayarları" size="xl" flush onClose={onClose}>
      <ProfileSection />
      <PasswordSection />
      <AppearanceSection />
      <SessionsSection />
    </Modal>
  )
}

function ProfileSection() {
  const user = useCurrentUser()
  const router = useRouter()
  const [name, setName] = useState(user.name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const trimmed = name.trim()
  const unchanged = trimmed === user.name

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!trimmed) {
      setError("Adını yaz.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      })
      if (res.status === 401) {
        reportUnauthorized()
        return
      }
      if (!res.ok) {
        setError(await errorOf(res, "Profil güncellenemedi."))
        return
      }
      toast.success("Profil güncellendi.")
      // The layout reads the user on the server; ask it again.
      router.refresh()
    } catch (err) {
      console.error("Profile update failed:", err)
      setError("Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className={sectionClass}>
      <h3 className={headingClass}>Profil</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="account-name" label="Ad" error={error}>
          <Input
            id="account-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            invalid={error !== null}
            autoComplete="name"
            maxLength={100}
          />
        </Field>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-medium">E-posta</span>
          <span className="flex h-9 items-center truncate text-sm text-muted-foreground">
            {user.email}
          </span>
        </div>
      </div>
      <div>
        <Button type="submit" variant="primary" disabled={saving || unchanged}>
          Kaydet
        </Button>
      </div>
    </form>
  )
}

function PasswordSection() {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [repeat, setRepeat] = useState("")
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ current?: string; next?: string; repeat?: string }>({})

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: typeof errors = {}
    if (!current) found.current = "Mevcut şifreni gir."
    if (next.length < PASSWORD_MIN_LENGTH) {
      found.next = `Yeni şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalı.`
    } else if (next === current) {
      found.next = "Yeni şifren mevcut şifrenden farklı olmalı."
    }
    if (repeat !== next) found.repeat = "Şifreler aynı değil."
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      if (res.status === 401) {
        reportUnauthorized()
        return
      }
      if (!res.ok) {
        setErrors({ current: await errorOf(res, "Şifre değiştirilemedi.") })
        return
      }
      setCurrent("")
      setNext("")
      setRepeat("")
      toast.success("Şifren değiştirildi. Diğer cihazlardaki oturumların kapatıldı.")
      window.dispatchEvent(new Event(SESSIONS_CHANGED))
    } catch (err) {
      console.error("Password change failed:", err)
      setErrors({ current: "Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className={sectionClass}>
      <h3 className={headingClass}>Şifre</h3>
      <Field id="account-current" label="Mevcut Şifre" error={errors.current} className="sm:max-w-[calc(50%-0.5rem)]">
        <Input
          id="account-current"
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          invalid={Boolean(errors.current)}
          autoComplete="current-password"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="account-new" label="Yeni Şifre" error={errors.next}>
          <Input
            id="account-new"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            invalid={Boolean(errors.next)}
            autoComplete="new-password"
          />
        </Field>
        <Field id="account-repeat" label="Yeni Şifre (Tekrar)" error={errors.repeat}>
          <Input
            id="account-repeat"
            type="password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            invalid={Boolean(errors.repeat)}
            autoComplete="new-password"
          />
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">
        En az {PASSWORD_MIN_LENGTH} karakter kullan. Şifreni değiştirdiğinde diğer
        cihazlardaki oturumların kapanır.
      </p>
      <div>
        <Button type="submit" disabled={saving}>
          Şifreyi Değiştir
        </Button>
      </div>
    </form>
  )
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  // The stored theme is only known in the browser.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- marks the first client render
  useEffect(() => setMounted(true), [])
  const active = mounted ? theme ?? "system" : null

  return (
    <div className={sectionClass}>
      <h3 className={headingClass}>Görünüm</h3>
      <div
        role="group"
        aria-label="Tema"
        className="inline-flex gap-0.5 self-start rounded-lg bg-foreground/[0.06] p-[3px]"
      >
        {THEMES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={active === id}
            onClick={() => setTheme(id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium transition-colors pointer-coarse:h-10",
              active === id
                ? "bg-background text-foreground shadow-sm"
                : "text-foreground/75 hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Sistem seçeneği cihazının açık ya da koyu ayarını izler.
      </p>
    </div>
  )
}

const SESSIONS_CHANGED = "kotion:sessions-changed"

function SessionsSection() {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/account/sessions")
      if (res.status === 401) {
        reportUnauthorized()
        return
      }
      if (!res.ok) throw new Error(`status ${res.status}`)
      const data = await res.json()
      setSessions(Array.isArray(data.sessions) ? data.sessions : [])
      setFailed(false)
    } catch (err) {
      console.error("Failed to load sessions:", err)
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list when the section opens
    load()
    window.addEventListener(SESSIONS_CHANGED, load)
    return () => window.removeEventListener(SESSIONS_CHANGED, load)
  }, [load])

  const revoke = async (id: string) => {
    setBusy(id)
    try {
      const res = await fetch(`/api/account/sessions/${id}`, { method: "DELETE" })
      if (res.status === 401) {
        reportUnauthorized()
        return
      }
      if (!res.ok && res.status !== 404) {
        toast.error(await errorOf(res, "Oturum kapatılamadı."))
        return
      }
      setSessions((list) => list?.filter((s) => s.id !== id) ?? null)
    } catch (err) {
      console.error("Failed to revoke session:", err)
      toast.error("Oturum kapatılamadı.")
    } finally {
      setBusy(null)
    }
  }

  const signOutEverywhere = async () => {
    setConfirmAll(false)
    setBusy("all")
    // Finish pending saves while the session is still valid.
    await flushPendingSaves()
    try {
      const res = await fetch("/api/account/sessions", { method: "DELETE" })
      if (!res.ok) throw new Error(`status ${res.status}`)
    } catch (err) {
      console.error("Sign out everywhere failed:", err)
      toast.error("Oturumlar kapatılamadı. Lütfen tekrar dene.")
      setBusy(null)
      return
    }
    clearAllRecovery()
    // A full load, so no in-memory state of this account survives.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login")
  }

  return (
    <div className={sectionClass}>
      <h3 className={headingClass}>Oturumlar</h3>

      {failed && (
        <p role="alert" className="text-sm text-danger">
          Oturumlar yüklenemedi.{" "}
          <button type="button" onClick={load} className="font-medium underline">
            Tekrar Dene
          </button>
        </p>
      )}

      {sessions === null && !failed && (
        <div className="h-14 animate-pulse rounded-lg bg-foreground/5" aria-hidden="true" />
      )}

      {sessions && sessions.length > 0 && (
        <ul className="rounded-lg border border-border">
          {sessions.map((session, index) => {
            const Icon = /iPhone|Android/.test(session.label) ? Smartphone : Monitor
            return (
              <li
                key={session.id}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5",
                  index > 0 && "border-t border-border"
                )}
              >
                <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{session.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {session.current
                      ? "Bu cihaz. Şimdi etkin."
                      : `Son kullanım: ${formatRelativeTime(session.lastSeenAt)}.`}
                  </p>
                </div>
                {!session.current && (
                  <Button
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => revoke(session.id)}
                  >
                    Oturumu Kapat
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div>
        <Button
          variant="danger-outline"
          icon={LogOut}
          disabled={busy !== null}
          onClick={() => setConfirmAll(true)}
        >
          Tüm Cihazlardan Çıkış Yap
        </Button>
      </div>

      {confirmAll && (
        <ConfirmModal
          title="Tüm Cihazlardan Çıkış Yapılsın mı?"
          message="Bu cihaz dahil bütün cihazlardaki oturumların kapanır. Devam etmek için yeniden giriş yapman gerekir."
          confirmLabel="Çıkış Yap"
          onConfirm={signOutEverywhere}
          onCancel={() => setConfirmAll(false)}
        />
      )}
    </div>
  )
}
