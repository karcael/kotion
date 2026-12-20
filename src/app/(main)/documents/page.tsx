"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { useSidebar } from "@/stores/use-sidebar"
import { Logo } from "@/components/logo"
import { PageIcon } from "@/components/page-icon"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { displayTitle, UNTITLED } from "@/lib/page-title"
import { formatRelativeTime } from "@/lib/format-relative-time"
import {
  templates,
  categoryLabels,
  type Template,
  type TemplateCategory,
} from "@/lib/templates"

const allCategories = Object.keys(categoryLabels) as TemplateCategory[]

export default function DocumentsPage() {
  const router = useRouter()
  const refresh = useSidebar((s) => s.refresh)
  const [creating, setCreating] = useState<string | null>(null)
  const [activeCategory, setActiveCategory] = useState<
    TemplateCategory | "all"
  >("all")
  const [recents, setRecents] = useState<
    { id: string; title: string; icon: string | null; updatedAt: string }[]
  >([])

  useEffect(() => {
    fetch("/api/documents?recent=true")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setRecents(Array.isArray(data) ? data : []))
      .catch((error) => {
        console.error("Failed to fetch recent pages:", error)
        setRecents([])
      })
  }, [])

  const filtered =
    activeCategory === "all"
      ? templates
      : templates.filter((t) => t.category === activeCategory)

  const handleCreate = async (template?: Template) => {
    const id = template?.id ?? "__blank__"
    if (creating) return
    setCreating(id)

    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: template?.name ?? UNTITLED,
          ...(template ? { content: template.content, icon: template.icon } : {}),
        }),
      })

      if (!res.ok) {
        toast.error("Sayfa oluşturulamadı.")
        return
      }
      const doc = await res.json()
      refresh()
      router.push(`/documents/${doc.id}`)
    } catch (error) {
      console.error("Failed to create document:", error)
      toast.error("Sayfa oluşturulamadı.")
    } finally {
      setCreating(null)
    }
  }

  const chipClass = (active: boolean) =>
    cn(
      "h-8 rounded-full border px-3 text-[13px] font-medium transition-colors pointer-coarse:h-10",
      active
        ? "border-foreground bg-foreground text-background"
        : "border-input text-foreground hover:bg-foreground/[0.06]"
    )

  const cardClass =
    "flex items-start gap-3 rounded-lg border border-border bg-card p-3.5 text-left transition-colors hover:bg-foreground/[0.04] disabled:cursor-not-allowed disabled:opacity-60"

  return (
    <div className="animate-fade-in mx-auto w-full max-w-4xl px-5 py-10 md:px-8">
      <div className="mb-10 text-center">
        <div className="mb-4 flex justify-center opacity-40">
          <Logo size={56} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Kotion&apos;a Hoş Geldin</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Notlarını, fikirlerini ve projelerini tek bir yerde topla.
        </p>
        <Button
          variant="primary"
          icon={Plus}
          onClick={() => handleCreate()}
          disabled={creating !== null}
          className="mt-6"
        >
          {creating === "__blank__" ? "Oluşturuluyor..." : "Boş Sayfa Oluştur"}
        </Button>
      </div>

      {recents.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-4 text-lg font-semibold">Kaldığın Yerden Devam Et</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recents.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => router.push(`/documents/${doc.id}`)}
                className={cn(cardClass, "items-center")}
              >
                <PageIcon icon={doc.icon} size={20} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {displayTitle(doc.title)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatRelativeTime(doc.updatedAt)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-lg font-semibold">Şablonlar</h2>

        <div role="group" aria-label="Kategori" className="mb-5 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            className={chipClass(activeCategory === "all")}
          >
            Tümü
          </button>
          {allCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={activeCategory === cat}
              onClick={() => setActiveCategory(cat)}
              className={chipClass(activeCategory === cat)}
            >
              {categoryLabels[cat]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => handleCreate(template)}
              disabled={creating !== null}
              className={cardClass}
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.05]"
              >
                <PageIcon icon={template.icon} size={20} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {creating === template.id ? "Oluşturuluyor..." : template.name}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                  {template.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
