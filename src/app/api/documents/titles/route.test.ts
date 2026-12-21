import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AccessInfo } from "@/lib/document-access"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { document: { findMany: vi.fn() } } }))
vi.mock("@/lib/document-access", () => ({ getAccessInfo: vi.fn() }))

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getAccessInfo } from "@/lib/document-access"
import { POST } from "./route"

interface Row {
  id: string
  title: string
  icon: string | null
  isArchived: boolean
}

// Pages in the database and what the signed-in user may do with them.
const PAGES: Row[] = [
  { id: "own", title: "Benim Sayfam", icon: "lucide:Star", isArchived: false },
  { id: "shared", title: "Paylaşılan", icon: null, isArchived: false },
  { id: "foreign", title: "Başkasının Sırrı", icon: null, isArchived: false },
  { id: "trashed", title: "Çöpteki", icon: null, isArchived: true },
  { id: "under-trash", title: "Çöpün Altında", icon: null, isArchived: false },
]

const access = (overrides: Partial<AccessInfo> = {}): AccessInfo => ({
  role: "VIEWER",
  depth: 0,
  isArchived: false,
  rootOwnerId: "someone",
  canManageSharing: false,
  ancestors: [],
  archivedAncestors: [],
  ...overrides,
})

const ACCESS: Record<string, AccessInfo | null> = {
  own: access({ role: "OWNER" }),
  shared: access(),
  foreign: null,
  trashed: access({ isArchived: true }),
  "under-trash": access({ archivedAncestors: [{ id: "parent", ownerId: "me" }] }),
}

const findMany = vi.mocked(prisma.document.findMany)

function request(body: unknown) {
  return new Request("http://localhost/api/documents/titles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  findMany.mockReset()
  findMany.mockImplementation((async (args: { where: { id: { in: string[] }; isArchived: boolean } }) =>
    PAGES.filter(
      (page) => args.where.id.in.includes(page.id) && page.isArchived === args.where.isArchived
    ).map(({ id, title, icon }) => ({ id, title, icon }))) as never)
  vi.mocked(getAccessInfo).mockReset()
  vi.mocked(getAccessInfo).mockImplementation(async (id: string) => ACCESS[id] ?? null)
})

describe("POST /api/documents/titles", () => {
  it("answers 401 without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null)
    const res = await POST(request({ ids: ["own"] }))
    expect(res.status).toBe(401)
    expect(findMany).not.toHaveBeenCalled()
  })

  it("rejects a malformed body", async () => {
    for (const body of ["{", [], { ids: "own" }, { ids: [1] }, {}]) {
      const res = await POST(request(body))
      expect(res.status, JSON.stringify(body)).toBe(400)
    }
  })

  it("rejects more than a hundred ids", async () => {
    const ids = Array.from({ length: 101 }, (_, i) => `p${i}`)
    const res = await POST(request({ ids }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: "Tek seferde en fazla 100 sayfa sorulabilir." })
  })

  it("returns only pages the user can read, outside the trash", async () => {
    const res = await POST(
      request({ ids: ["own", "shared", "foreign", "trashed", "under-trash", "missing", "own"] })
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([
      { id: "own", title: "Benim Sayfam", icon: "lucide:Star" },
      { id: "shared", title: "Paylaşılan", icon: null },
    ])
  })

  it("checks access for every page it would answer for", async () => {
    await POST(request({ ids: ["own", "foreign"] }))
    expect(vi.mocked(getAccessInfo).mock.calls.map(([id, userId]) => [id, userId])).toEqual([
      ["own", "me"],
      ["foreign", "me"],
    ])
  })

  it("skips ids that cannot be page ids without asking the database", async () => {
    const res = await POST(request({ ids: ["../own", "", "a".repeat(65)] }))
    expect(await res.json()).toEqual([])
    expect(findMany).not.toHaveBeenCalled()
  })

  it("answers 500 with a message when the database fails", async () => {
    findMany.mockRejectedValueOnce(new Error("down"))
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await POST(request({ ids: ["own"] }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: "Sayfa adları yüklenirken bir hata oluştu." })
    spy.mockRestore()
  })
})
