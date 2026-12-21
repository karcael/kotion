import { Link2Off } from "lucide-react"
import { StatusScreen } from "@/components/status-screen"

/** A public link that does not exist, was switched off or leads to the trash. */
export default function PublicNotFound() {
  return (
    <div className="h-dvh">
      <StatusScreen
        icon={Link2Off}
        title="Bağlantı Geçersiz"
        description="Bu bağlantı kapatılmış ya da sayfa kaldırılmış olabilir."
      />
    </div>
  )
}
