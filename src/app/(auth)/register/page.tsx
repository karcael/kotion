"use client"

import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { Logo } from "@/components/logo"

export default function RegisterPage() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Kayıt tamamlanamadı.")
        return
      }

      router.push("/documents")
      router.refresh()
    } catch {
      setError("Bir hata oluştu. Lütfen tekrar dene.")
    } finally {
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
            Kotion&apos;a Katıl
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Davet edildiğin e-posta adresiyle hesabını oluştur.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="animate-slide-down rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
              {error}
            </div>
          )}

          <Field id="name" label="Ad Soyad">
            <Input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Adın ve soyadın"
              required
              autoComplete="name"
            />
          </Field>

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
              minLength={8}
              autoComplete="new-password"
            />
          </Field>

          <Button type="submit" variant="primary" disabled={loading} className="mt-2 h-10 w-full">
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              "Kayıt Ol"
            )}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Zaten hesabın var mı?{" "}
          <Link
            href="/login"
            className="font-semibold text-accent underline-offset-2 hover:underline"
          >
            Giriş Yap
          </Link>
        </p>
      </div>
    </div>
  )
}
