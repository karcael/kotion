import { reportUnauthorized } from "./session-check"
import { validateAttachmentFile } from "./attachment-rules"

/** An attachment the server stored, as the upload route returns it. */
export interface UploadedAttachment {
  id: string
  name: string
  mimeType: string
  size: number
  url: string
}

export interface UploadAttachmentOptions {
  /** Called with the share of the file sent so far, from 0 to 1. */
  onProgress?: (fraction: number) => void
  /** Aborting it cancels the upload; the promise then rejects with an AbortError. */
  signal?: AbortSignal
}

const NETWORK_ERROR = "Yükleme sırasında bir hata oluştu."
const SERVER_ERROR = "Dosya yüklenemedi."
const SESSION_ERROR = "Oturum bulunamadı. Lütfen tekrar giriş yap."

/** True for the error an upload rejects with when it was cancelled. */
export function isUploadAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
}

const abortError = () => new DOMException("The upload was cancelled.", "AbortError")

function parseBody(text: string): Record<string, unknown> | null {
  try {
    const data: unknown = JSON.parse(text)
    return data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function toAttachment(data: Record<string, unknown> | null): UploadedAttachment | null {
  if (!data) return null
  const { id, name, mimeType, size, url } = data
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof mimeType !== "string" ||
    typeof size !== "number" ||
    typeof url !== "string"
  ) {
    return null
  }
  return { id, name, mimeType, size, url }
}

/**
 * Uploads a file as an attachment of the page and returns its record.
 * Throws an Error whose message is the Turkish sentence to show to the user,
 * or an AbortError (see isUploadAbort) when `signal` cancelled it.
 *
 * XMLHttpRequest instead of fetch: only it reports upload progress in every
 * browser, and attachments can be large.
 */
export function uploadAttachment(
  documentId: string,
  file: File,
  options: UploadAttachmentOptions = {}
): Promise<UploadedAttachment> {
  const { onProgress, signal } = options

  const invalid = validateAttachmentFile(file)
  if (invalid) return Promise.reject(new Error(invalid))
  if (signal?.aborted) return Promise.reject(abortError())

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const onAbortSignal = () => xhr.abort()
    const finish = () => signal?.removeEventListener("abort", onAbortSignal)

    xhr.open("POST", `/api/documents/${encodeURIComponent(documentId)}/attachments`)
    xhr.responseType = "text"

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.min(1, event.loaded / event.total))
      }
    }

    xhr.onload = () => {
      finish()
      const data = parseBody(xhr.responseText)
      const message = typeof data?.error === "string" ? data.error : null

      if (xhr.status === 401) {
        void reportUnauthorized()
        reject(new Error(message ?? SESSION_ERROR))
        return
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(message ?? SERVER_ERROR))
        return
      }
      const attachment = toAttachment(data)
      if (!attachment) {
        reject(new Error(SERVER_ERROR))
        return
      }
      resolve(attachment)
    }
    xhr.onerror = () => {
      finish()
      reject(new Error(NETWORK_ERROR))
    }
    xhr.onabort = () => {
      finish()
      reject(abortError())
    }

    signal?.addEventListener("abort", onAbortSignal, { once: true })

    const body = new FormData()
    body.append("file", file, file.name)
    xhr.send(body)
  })
}
