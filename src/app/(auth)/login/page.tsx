"use client"

import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { useState } from "react"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { Logo } from "@/components/logo"
import { safeNextPath } from "@/lib/session-policy"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Giriş yapılamadı.")
        setLoading(false)
        return
      }

      // Full page load on purpose: it starts the app with clean client state
      // and returns the user to the page they were on before signing in.
      const next = new URLSearchParams(window.location.search).get("next")
      window.location.assign(safeNextPath(next))
    } catch {
      setError("Bir hata oluştu. Lütfen tekrar dene.")
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[400px] animate-slide-up">
      <div className="rounded-2xl border border-border/50 bg-card/80 p-8 shadow-xl backdrop-blur-sm">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <Logo size={56} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Tekrar Hoş Geldin
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Hesabına giriş yap.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="animate-slide-down rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
              {error}
            </div>
          )}

          <Field id="email" label="E-posta">
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ad@ornek.com"
              required
              autoComplete="email"
            />
          </Field>

          <Field id="password" label="Şifre">
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </Field>

          <Button type="submit" variant="primary" disabled={loading} className="mt-2 h-10 w-full">
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              "Giriş Yap"
            )}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Davet mi aldın?{" "}
          <Link
            href="/register"
            className="font-semibold text-accent underline-offset-2 hover:underline"
          >
            Kayıt Ol
          </Link>
        </p>
      </div>
    </div>
  )
}
