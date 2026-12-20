import { toast } from "sonner"
import { UNTITLED } from "@/lib/page-title"

/**
 * Creates an empty page, optionally under a parent. Returns its id, or null
 * after telling the user that it failed. Every "new page" control uses this.
 */
export async function createPage(parentId?: string): Promise<string | null> {
  try {
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parentId ? { title: UNTITLED, parentId } : { title: UNTITLED }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      toast.error(
        typeof body?.error === "string" ? body.error : "Sayfa oluşturulamadı."
      )
      return null
    }
    const doc = await res.json()
    return doc.id as string
  } catch (error) {
    console.error("Failed to create page:", error)
    toast.error("Sayfa oluşturulamadı. Bağlantını kontrol edip tekrar dene.")
    return null
  }
}
