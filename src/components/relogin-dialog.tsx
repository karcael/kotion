"use client"

import { useState } from "react"
import { Loader2, ShieldAlert } from "lucide-react"
import { useSession } from "@/stores/use-session"
import { useCurrentUser } from "@/components/providers/current-user"
import { DialogFrame } from "@/components/dialog-frame"

/**
 * Shown when the session ends while the app is open. The user signs in again
 * in place, so the page behind (and anything typed into it) stays as it is.
 * It cannot be dismissed: every request would fail until the session is back.
 */
export function ReloginDialog() {
  const user = useCurrentUser()
  const sessionExpired = useSession((s) => s.sessionExpired)
  const setSessionExpired = useSession((s) => s.setSessionExpired)
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  if (!sessionExpired) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password }),
      })

      if (res.status === 401) {
        setError("Şifre hatalı. Lütfen tekrar dene.")
        return
      }
      if (res.status === 429) {
        const data = await res.json().catch(() => null)
        setError(data?.error || "Çok fazla deneme yaptın. Biraz sonra tekrar dene.")
        return
      }
      if (!res.ok) {
        setError("Giriş yapılamadı. Lütfen tekrar dene.")
        return
      }

      const data = await res.json()
      if (data?.user?.id !== user.id) {
        // A different account signed in: the page behind belongs to someone
        // else, so start over with a clean load.
        window.location.assign("/documents")
        return
      }

      setPassword("")
      setSessionExpired(false)
    } catch {
      setError("Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.")
    } finally {
      setLoading(false)
    }
  }

  const handleSwitchAccount = () => {
    const next = `${window.location.pathname}${window.location.search}`
    window.location.assign(`/login?next=${encodeURIComponent(next)}`)
  }

  return (
    <DialogFrame
      id="relogin"
      icon={ShieldAlert}
      tone="warning"
      layer="top"
      title="Oturumun Sona Erdi"
      description="Devam etmek için şifreni gir. Sayfan ve yazdıkların yerinde duruyor."
      onSubmit={handleSubmit}
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {/* Lets password managers match the saved login for this account. */}
      <input
        type="email"
        name="email"
        autoComplete="username"
        value={user.email}
        readOnly
        hidden
      />

      <p className="mb-3 truncate text-sm text-muted-foreground">
        {user.email}
      </p>

      <label
        htmlFor="relogin-password"
        className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
      >
        Şifre
      </label>
      <input
        id="relogin-password"
        type="password"
        name="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        autoFocus
        autoComplete="current-password"
        className="mt-1.5 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none transition-all duration-200 focus:border-accent focus:ring-2 focus:ring-accent/20"
      />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleSwitchAccount}
          className="rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Farklı Bir Hesapla Giriş Yap
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex min-w-28 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            "Devam Et"
          )}
        </button>
      </div>
    </DialogFrame>
  )
}
