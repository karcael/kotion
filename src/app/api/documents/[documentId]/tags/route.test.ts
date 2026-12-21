import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"
import type { AccessInfo } from "@/lib/document-access"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/document-access", () => ({ getAccessInfo: vi.fn() }))
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: vi.fn(),
    documentTag: { deleteMany: vi.fn(), createMany: vi.fn() },
  }
  return {
    prisma: {
      tag: { count: vi.fn() },
      documentTag: { findMany: vi.fn() },
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
      __tx: tx,
    },
  }
})

import { getSession } from "@/lib/auth"
import { getAccessInfo } from "@/lib/document-access"
import { prisma } from "@/lib/prisma"
import { GET, PUT } from "./route"

const db = prisma as unknown as {
  tag: { count: ReturnType<typeof vi.fn> }
  documentTag: { findMany: ReturnType<typeof vi.fn> }
  $transaction: ReturnType<typeof vi.fn>
  __tx: {
    $executeRaw: ReturnType<typeof vi.fn>
    documentTag: { deleteMany: ReturnType<typeof vi.fn>; createMany: ReturnType<typeof vi.fn> }
  }
}

const params = (documentId: string) => ({ params: Promise.resolve({ documentId }) })

const put = (body: unknown, headers: Record<string, string> = {}) =>
  PUT(
    new Request("http://localhost/api/documents/page/tags", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
    params("page")
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  vi.mocked(getAccessInfo).mockResolvedValue({
    role: "VIEWER",
    isArchived: false,
    archivedAncestors: [],
  } as unknown as AccessInfo)
  db.$transaction.mockImplementation(async (fn: (t: typeof db.__tx) => Promise<unknown>) => fn(db.__tx))
  db.documentTag.findMany.mockResolvedValue([
    { tag: { id: "t2", name: "Okul", color: "blue" } },
    { tag: { id: "t1", name: "çay", color: "red" } },
  ])
})

describe("GET /api/documents/[documentId]/tags", () => {
  it("answers 401 without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null)
    const res = await GET(new Request("http://localhost"), params("page"))
    expect(res.status).toBe(401)
  })

  it("answers 404 without read access and reveals no tags", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue(null)
    const res = await GET(new Request("http://localhost"), params("page"))
    expect(res.status).toBe(404)
    expect(db.documentTag.findMany).not.toHaveBeenCalled()
  })

  it("lists only the caller's own tags, in Turkish order", async () => {
    const res = await GET(new Request("http://localhost"), params("page"))
    expect(res.status).toBe(200)
    expect((await res.json()).map((t: { name: string }) => t.name)).toEqual(["çay", "Okul"])
    expect(db.documentTag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { documentId: "page", tag: { userId: "me" } } })
    )
  })
})

describe("PUT /api/documents/[documentId]/tags", () => {
  it("refuses a cross-site request", async () => {
    const res = await put({ tagIds: [] }, { "Sec-Fetch-Site": "cross-site" })
    expect(res.status).toBe(403)
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("refuses a body without a list of ids", async () => {
    const res = await put({ tagIds: "t1" })
    expect(res.status).toBe(400)
  })

  it("refuses more than 20 tags", async () => {
    const tagIds = Array.from({ length: 21 }, (_, i) => `t${i}`)
    const res = await put({ tagIds })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: "Bir sayfaya en fazla 20 etiket ekleyebilirsin." })
  })

  it("answers 404 without read access", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue(null)
    const res = await put({ tagIds: ["t1"] })
    expect(res.status).toBe(404)
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("refuses a page in the trash", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue({
      role: "OWNER",
      isArchived: true,
      archivedAncestors: [],
    } as unknown as AccessInfo)
    const res = await put({ tagIds: ["t1"] })
    expect(res.status).toBe(409)
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("refuses a page under a page in the trash", async () => {
    vi.mocked(getAccessInfo).mockResolvedValue({
      role: "OWNER",
      isArchived: false,
      archivedAncestors: [{ id: "parent", ownerId: "me" }],
    } as unknown as AccessInfo)
    const res = await put({ tagIds: ["t1"] })
    expect(res.status).toBe(409)
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  const foreignKeyError = () =>
    new Prisma.PrismaClientKnownRequestError("Foreign key constraint violated", {
      code: "P2003",
      clientVersion: "test",
    })

  it("answers 404 when a tag is deleted between the check and the insert", async () => {
    db.tag.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1)
    db.$transaction.mockRejectedValueOnce(foreignKeyError())
    const res = await put({ tagIds: ["t1", "t2"] })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Etiket bulunamadı." })
  })

  it("answers 404 for the page when the page is deleted meanwhile", async () => {
    db.tag.count.mockResolvedValue(2)
    db.$transaction.mockRejectedValueOnce(foreignKeyError())
    const res = await put({ tagIds: ["t1", "t2"] })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Sayfa bulunamadı." })
  })

  it("answers someone else's tag id like an unknown one", async () => {
    db.tag.count.mockResolvedValue(1)
    const res = await put({ tagIds: ["t1", "foreign"] })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Etiket bulunamadı." })
    expect(db.tag.count).toHaveBeenCalledWith({
      where: { id: { in: ["t1", "foreign"] }, userId: "me" },
    })
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("lets a viewer replace their own tags, touching only their own links", async () => {
    db.tag.count.mockResolvedValue(2)
    const res = await put({ tagIds: ["t1", "t2", "t1"] })
    expect(res.status).toBe(200)
    expect(db.__tx.$executeRaw).toHaveBeenCalledTimes(1)
    expect(db.__tx.documentTag.deleteMany).toHaveBeenCalledWith({
      where: { documentId: "page", tag: { userId: "me" }, tagId: { notIn: ["t1", "t2"] } },
    })
    expect(db.__tx.documentTag.createMany).toHaveBeenCalledWith({
      data: [
        { documentId: "page", tagId: "t1" },
        { documentId: "page", tagId: "t2" },
      ],
      skipDuplicates: true,
    })
  })

  it("clears the caller's tags with an empty list", async () => {
    db.tag.count.mockResolvedValue(0)
    const res = await put({ tagIds: [] })
    expect(res.status).toBe(200)
    expect(db.__tx.documentTag.deleteMany).toHaveBeenCalled()
    expect(db.__tx.documentTag.createMany).not.toHaveBeenCalled()
  })
})
