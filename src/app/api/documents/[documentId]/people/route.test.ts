import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AccessInfo } from "@/lib/document-access"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: vi.fn() } }))
vi.mock("@/lib/document-access", () => ({ getAccessInfo: vi.fn() }))

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getAccessInfo } from "@/lib/document-access"
import { GET } from "./route"

const queryRaw = vi.mocked(prisma.$queryRaw)

const call = (documentId: string) =>
  GET(new Request(`http://localhost/api/documents/${documentId}/people`), {
    params: Promise.resolve({ documentId }),
  })

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  vi.mocked(getAccessInfo).mockReset()
  queryRaw.mockReset()
  // Even if a query ever selected more columns, only id and name go out.
  queryRaw.mockResolvedValue([
    { id: "u3", name: "Zeynep", email: "zeynep@example.com" },
    { id: "u1", name: "Çağla", email: "cagla@example.com" },
    { id: "u2", name: "Cem", email: "cem@example.com" },
  ] as never)
})

describe("GET /api/documents/[documentId]/people", () => {
  it("answers 401 without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null)
    const res = await call("page")
    expect(res.status).toBe(401)
    expect(queryRaw).not.toHaveBeenCalled()
  })

  it("answers 404 and reveals nobody to someone who cannot read the page", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue(null)
    const res = await call("page")
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Sayfa bulunamadı." })
    expect(queryRaw).not.toHaveBeenCalled()
  })

  it("lists names and ids only, in Turkish alphabetical order, for any reader", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue({ role: "VIEWER" } as AccessInfo)
    const res = await call("page")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([
      { id: "u2", name: "Cem" },
      { id: "u1", name: "Çağla" },
      { id: "u3", name: "Zeynep" },
    ])
    expect(vi.mocked(getAccessInfo)).toHaveBeenCalledWith("page", "me")
  })

  it("answers 500 with a message when the database fails", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue({ role: "OWNER" } as AccessInfo)
    queryRaw.mockRejectedValueOnce(new Error("down"))
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await call("page")
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: "Kişiler yüklenirken bir hata oluştu." })
    spy.mockRestore()
  })
})
