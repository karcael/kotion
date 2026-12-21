import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/prisma", () => ({
  prisma: {
    publicLink: { findUnique: vi.fn() },
    document: { findFirst: vi.fn(), findMany: vi.fn() },
    attachment: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))
vi.mock("@/lib/public-response", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/public-response")>()),
  uploadedFileResponse: vi.fn(async () => new Response("bytes")),
}))

import { prisma } from "@/lib/prisma"
import { publicFileKey } from "@/lib/public-file-key"
import { publicFileName } from "@/lib/public-link"
import { uploadedFileResponse } from "@/lib/public-response"
import { GET } from "./route"

const db = prisma as unknown as {
  publicLink: { findUnique: ReturnType<typeof vi.fn> }
  document: {
    findFirst: ReturnType<typeof vi.fn>
    findMany: ReturnType<typeof vi.fn>
  }
  attachment: { findMany: ReturnType<typeof vi.fn> }
  $queryRaw: ReturnType<typeof vi.fn>
}

const TOKEN = "F".repeat(43)
const UNKNOWN = "G".repeat(43)

const get = (token: string, file: string, address: string) =>
  GET(new Request(`http://localhost/api/public/${token}/files/${file}`, {
    headers: { "cf-connecting-ip": address, host: "notes.example.com" },
  }), { params: Promise.resolve({ token, file }) })

beforeEach(() => {
  vi.clearAllMocks()
  db.publicLink.findUnique.mockImplementation(async ({ where }: { where: { token: string } }) =>
    where.token === TOKEN
      ? { document: { id: "page", isArchived: false, contentVersion: 0, updatedAt: new Date(0) } }
      : null
  )
  db.document.findFirst.mockResolvedValue({
    title: "Sayfa",
    icon: null,
    coverImage: null,
    content: {
      type: "doc",
      content: [
        { type: "image", attrs: { src: "/api/files/u1/a.png", caption: "/api/files/u1/hidden.png" } },
      ],
    },
  })
  db.document.findMany.mockResolvedValue([])
  db.attachment.findMany.mockResolvedValue([])
  db.$queryRaw.mockResolvedValue([{ archived: false }])
})

describe("GET /api/public/[token]/files/[file]", () => {
  it("serves a file the page shows by its opaque name", async () => {
    const name = publicFileName(publicFileKey(TOKEN, "u1/a.png"), "u1/a.png")
    const res = await get(TOKEN, name, "203.0.113.10")
    expect(res.status).toBe(200)
    expect(uploadedFileResponse).toHaveBeenCalledWith("u1/a.png")
  })

  it("does not take upload paths, nor the key of a file the page only mentions", async () => {
    for (const file of [
      "u1%2Fa.png",
      "a.png",
      publicFileName(publicFileKey(TOKEN, "u1/hidden.png"), "u1/hidden.png"),
      publicFileName(publicFileKey(UNKNOWN, "u1/a.png"), "u1/a.png"),
      `${publicFileKey(TOKEN, "u1/a.png")}.jpg`,
    ]) {
      const res = await get(TOKEN, file, "203.0.113.11")
      expect(res.status, file).toBe(404)
    }
    expect(uploadedFileResponse).not.toHaveBeenCalled()
  })

  it("never counts unknown files under a valid token as misses", async () => {
    const address = "203.0.113.12"
    for (let i = 0; i < 60; i++) {
      expect((await get(TOKEN, `stale${i}.png`, address)).status).toBe(404)
    }
    // The address has no misses: an unknown token still answers 404, not 429.
    expect((await get(UNKNOWN, "x.png", address)).status).toBe(404)
  })

  it("counts files under an unknown token as misses", async () => {
    const address = "203.0.113.13"
    const statuses: number[] = []
    for (let i = 0; i < 31; i++) statuses.push((await get(UNKNOWN, "x.png", address)).status)
    expect(statuses.slice(0, 30).every((s) => s === 404)).toBe(true)
    expect(statuses[30]).toBe(429)
    // A valid token still answers.
    const name = publicFileName(publicFileKey(TOKEN, "u1/a.png"), "u1/a.png")
    expect((await get(TOKEN, name, address)).status).toBe(200)
  })
})
