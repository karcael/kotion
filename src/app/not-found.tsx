import Link from "next/link"
import { FileQuestion } from "lucide-react"
import { StatusScreen, statusActionClass } from "@/components/status-screen"

export default function NotFound() {
  return (
    <div className="h-screen">
      <StatusScreen
        icon={FileQuestion}
        title="Sayfa Bulunamadı"
        description="Aradığın adres yok ya da taşınmış olabilir."
      >
        <Link href="/documents" className={statusActionClass.primary}>
          Ana Sayfaya Dön
        </Link>
      </StatusScreen>
    </div>
  )
}
