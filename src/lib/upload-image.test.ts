import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

vi.mock("./session-check", () => ({
  reportUnauthorized: vi.fn(() => Promise.resolve("expired")),
}))

import { reportUnauthorized } from "./session-check"
import { MAX_IMAGE_BYTES, uploadImage, validateImageFile } from "./upload-image"

const png = (size = 1000) =>
  new File([new Uint8Array(size)], "ekran.png", { type: "image/png" })

describe("validateImageFile", () => {
  it("accepts the supported image types up to 5 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/gif", "image/webp"]) {
      expect(validateImageFile({ type, size: 1000 })).toBeNull()
    }
    expect(validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull()
  })

  it("rejects other types, SVG included", () => {
    expect(validateImageFile({ type: "image/svg+xml", size: 10 })).toBe(
      "Sadece JPEG, PNG, GIF ve WebP desteklenir."
    )
    expect(validateImageFile({ type: "application/pdf", size: 10 })).toBe(
      "Sadece JPEG, PNG, GIF ve WebP desteklenir."
    )
  })

  it("rejects files larger than 5 MB", () => {
    expect(
      validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })
    ).toBe("Dosya boyutu 5 MB'tan büyük olamaz.")
  })
})

describe("uploadImage", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.mocked(reportUnauthorized).mockClear()
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const respond = (status: number, body?: unknown) =>
    fetchMock.mockResolvedValueOnce(
      new Response(body === undefined ? "oops" : JSON.stringify(body), { status })
    )

  it("sends the file and returns its address", async () => {
    respond(200, { url: "/api/files/u1/a.png" })
    const file = png()

    await expect(uploadImage(file)).resolves.toBe("/api/files/u1/a.png")

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/upload")
    expect(init.method).toBe("POST")
    expect((init.body as FormData).get("file")).toBe(file)
  })

  it("checks the file before sending anything", async () => {
    await expect(uploadImage(png(MAX_IMAGE_BYTES + 1))).rejects.toThrow(
      "Dosya boyutu 5 MB'tan büyük olamaz."
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("passes on the server's message", async () => {
    respond(400, { error: "Yüklenecek dosya seçilmedi." })
    await expect(uploadImage(png())).rejects.toThrow("Yüklenecek dosya seçilmedi.")
  })

  it("uses a general message when the server sends none", async () => {
    respond(500)
    await expect(uploadImage(png())).rejects.toThrow("Görsel yüklenemedi.")
  })

  it("treats an answer without an address as a failure", async () => {
    respond(200, {})
    await expect(uploadImage(png())).rejects.toThrow("Görsel yüklenemedi.")
  })

  it("reports a network error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await expect(uploadImage(png())).rejects.toThrow(
      "Yükleme sırasında bir hata oluştu."
    )
  })

  it("reports an ended session", async () => {
    respond(401, { error: "Oturum bulunamadı. Lütfen tekrar giriş yap." })
    await expect(uploadImage(png())).rejects.toThrow(
      "Oturum bulunamadı. Lütfen tekrar giriş yap."
    )
    expect(reportUnauthorized).toHaveBeenCalledOnce()
  })
})
