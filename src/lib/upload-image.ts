import { reportUnauthorized } from "./session-check"

// Must match the checks in src/app/api/upload/route.ts.
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const TYPE_ERROR = "Sadece JPEG, PNG, GIF ve WebP desteklenir."
const SIZE_ERROR = "Dosya boyutu 5 MB'tan büyük olamaz."
const NETWORK_ERROR = "Yükleme sırasında bir hata oluştu."
const SERVER_ERROR = "Görsel yüklenemedi."
const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."

/** The sentence to show when the file cannot be uploaded, or null. */
export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return TYPE_ERROR
  if (file.size > MAX_IMAGE_BYTES) return SIZE_ERROR
  return null
}

/** True for files the upload accepts by type, whatever their size. */
export function isImageFile(file: { type: string }): boolean {
  return ALLOWED_IMAGE_TYPES.includes(file.type)
}

/**
 * Uploads an image and returns its address. Throws an Error whose message is
 * the Turkish sentence to show to the user.
 */
export async function uploadImage(file: File): Promise<string> {
  const invalid = validateImageFile(file)
  if (invalid) throw new Error(invalid)

  const body = new FormData()
  body.append("file", file)

  let res: Response
  try {
    res = await fetch("/api/upload", { method: "POST", body })
  } catch {
    throw new Error(NETWORK_ERROR)
  }

  const data: unknown = await res.json().catch(() => null)
  const field = (name: string) =>
    data && typeof data === "object" && typeof (data as Record<string, unknown>)[name] === "string"
      ? ((data as Record<string, unknown>)[name] as string)
      : null

  if (res.status === 401) {
    void reportUnauthorized()
    throw new Error(field("error") ?? SESSION_ERROR)
  }
  if (!res.ok) throw new Error(field("error") ?? SERVER_ERROR)

  const url = field("url")
  if (!url) throw new Error(SERVER_ERROR)
  return url
}
