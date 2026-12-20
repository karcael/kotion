"use client"

import { useEffect } from "react"
import Link from "next/link"
import { TriangleAlert } from "lucide-react"
import { StatusScreen, statusActionClass } from "@/components/status-screen"

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Unhandled application error:", error)
  }, [error])

  return (
    <div className="h-screen">
      <StatusScreen
        icon={TriangleAlert}
        title="Bir Şeyler Ters Gitti"
        description="Beklenmeyen bir hata oluştu. Tekrar denersen büyük olasılıkla düzelir."
      >
        <button type="button" onClick={reset} className={statusActionClass.primary}>
          Tekrar Dene
        </button>
        <Link href="/documents" className={statusActionClass.secondary}>
          Ana Sayfaya Dön
        </Link>
      </StatusScreen>
    </div>
  )
}
