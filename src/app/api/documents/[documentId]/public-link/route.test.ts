import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"
import type { AccessInfo } from "@/lib/document-access"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/document-access", () => ({ getAccessInfo: vi.fn() }))
vi.mock("@/lib/request-origin", () => ({ isSameOriginRequest: vi.fn(() => true) }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    publicLink: { findUnique: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
    document: { update: vi.fn(), updateMany: vi.fn() },
    $executeRaw: vi.fn(),
  },
}))

import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { prisma } from "@/lib/prisma"
import { DELETE, GET, POST } from "./route"

const db = prisma as unknown as {
  publicLink: {
    findUnique: ReturnType<typeof vi.fn>
    create: ReturnType<typeof vi.fn>
    deleteMany: ReturnType<typeof vi.fn>
  }
  document: { update: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> }
  $executeRaw: ReturnType<typeof vi.fn>
}

const PAGE = "page1"
const TOKEN = "K".repeat(43)
const SINCE = new Date("2026-12-01T10:00:00.000Z")

const owner = (overrides: Partial<AccessInfo> = {}): AccessInfo => ({
  role: "OWNER",
  depth: 0,
  isArchived: false,
  rootOwnerId: "me",
  canManageSharing: true,
  ancestors: [],
  archivedAncestors: [],
  ...overrides,
})

const call = (handler: typeof GET, method: string) =>
  handler(
    new Request(`http://notes.example.com/api/documents/${PAGE}/public-link`, {
      method,
      headers: { host: "notes.example.com" },
    }),
    { params: Promise.resolve({ documentId: PAGE }) }
  )

const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError("constraint", { code, clientVersion: "test" })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  vi.mocked(getAccessInfo).mockResolvedValue(owner())
  db.publicLink.findUnique.mockResolvedValue(null)
})

describe("GET /api/documents/[documentId]/public-link", () => {
  it("answers the off state while the page has no link", async () => {
    const res = await call(GET, "GET")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ enabled: false, url: null, path: null, since: null })
    expect(db.publicLink.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { documentId: PAGE } })
    )
  })

  it("answers the address and since when from the link row", async () => {
    db.publicLink.findUnique.mockResolvedValue({ token: TOKEN, createdAt: SINCE })
    const res = await call(GET, "GET")
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({
      enabled: true,
      url: `https://notes.example.com/p/${TOKEN}`,
      path: `/p/${TOKEN}`,
      since: SINCE.toISOString(),
    })
  })

  it("is for the owner of the tree only", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue(owner({ role: "EDITOR", canManageSharing: false }))
    expect((await call(GET, "GET")).status).toBe(403)
    vi.mocked(getAccessInfo).mockResolvedValue(null)
    expect((await call(GET, "GET")).status).toBe(404)
    expect(db.publicLink.findUnique).not.toHaveBeenCalled()
  })
})

describe("POST /api/documents/[documentId]/public-link", () => {
  it("creates a link row and leaves the page row alone", async () => {
    db.publicLink.create.mockImplementation(async ({ data }: { data: { token: string } }) => ({
      token: data.token,
      createdAt: SINCE,
    }))
    const res = await call(POST, "POST")
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.enabled).toBe(true)
    expect(body.path).toMatch(/^\/p\/[A-Za-z0-9_-]{43}$/)
    expect(body.since).toBe(SINCE.toISOString())
    expect(db.publicLink.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { token: expect.any(String), documentId: PAGE } })
    )
    // Switching the link is not an edit: the page's updatedAt stays.
    expect(db.document.update).not.toHaveBeenCalled()
    expect(db.document.updateMany).not.toHaveBeenCalled()
    expect(db.$executeRaw).not.toHaveBeenCalled()
  })

  it("keeps a link that is already on", async () => {
    db.publicLink.findUnique.mockResolvedValue({ token: TOKEN, createdAt: SINCE })
    const body = await (await call(POST, "POST")).json()
    expect(body.path).toBe(`/p/${TOKEN}`)
    expect(db.publicLink.create).not.toHaveBeenCalled()
  })

  it("answers the winner's link when two requests race", async () => {
    db.publicLink.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ token: TOKEN, createdAt: SINCE })
    db.publicLink.create.mockRejectedValue(knownError("P2002"))
    const res = await call(POST, "POST")
    expect(res.status).toBe(200)
    expect((await res.json()).path).toBe(`/p/${TOKEN}`)
  })

  it("answers 404 when the page was deleted while the request ran", async () => {
    db.publicLink.create.mockRejectedValue(knownError("P2003"))
    expect((await call(POST, "POST")).status).toBe(404)
  })

  it("refuses a page in the trash or under a trashed page", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue(owner({ isArchived: true }))
    expect((await call(POST, "POST")).status).toBe(409)
    vi.mocked(getAccessInfo).mockResolvedValue(
      owner({ archivedAncestors: [{ id: "parent", ownerId: "me" }] })
    )
    expect((await call(POST, "POST")).status).toBe(409)
    expect(db.publicLink.create).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/documents/[documentId]/public-link", () => {
  it("deletes the link row for good", async () => {
    db.publicLink.deleteMany.mockResolvedValue({ count: 1 })
    const res = await call(DELETE, "DELETE")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ enabled: false, url: null, path: null, since: null })
    expect(db.publicLink.deleteMany).toHaveBeenCalledWith({ where: { documentId: PAGE } })
    expect(db.document.update).not.toHaveBeenCalled()
  })
})
