"use client"

import { useState } from "react"
import { Loader2, ShieldAlert } from "lucide-react"
import { useSession } from "@/stores/use-session"
import { useCurrentUser } from "@/components/providers/current-user"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"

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
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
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
    // A full load, so nothing of the current account stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(next)}`)
  }

  return (
    <Modal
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
          className="mb-4 rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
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

      <Field id="relogin-password" label="Şifre">
        <Input
          id="relogin-password"
          type="password"
          name="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          data-autofocus=""
          autoComplete="current-password"
        />
      </Field>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={handleSwitchAccount} className="-ml-2">
          Farklı Bir Hesapla Giriş Yap
        </Button>
        <Button type="submit" variant="primary" disabled={loading} className="min-w-28">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            "Devam Et"
          )}
        </Button>
      </div>
    </Modal>
  )
}
