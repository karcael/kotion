import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    tag: { updateMany: vi.fn(), deleteMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { DELETE, PATCH } from "./route"

const db = prisma as unknown as {
  tag: { updateMany: ReturnType<typeof vi.fn>; deleteMany: ReturnType<typeof vi.fn> }
  $queryRaw: ReturnType<typeof vi.fn>
}

const params = { params: Promise.resolve({ tagId: "t1" }) }

const patch = (body: unknown, headers: Record<string, string> = {}) =>
  PATCH(
    new Request("http://localhost/api/tags/t1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
    params
  )

const remove = (headers: Record<string, string> = {}) =>
  DELETE(new Request("http://localhost/api/tags/t1", { method: "DELETE", headers }), params)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  db.$queryRaw.mockResolvedValue([{ id: "t1", name: "İş", color: "green", pageCount: 3 }])
})

describe("PATCH /api/tags/[tagId]", () => {
  it("renames with a cleaned name and the Turkish key, only within the caller's tags", async () => {
    db.tag.updateMany.mockResolvedValue({ count: 1 })
    const res = await patch({ name: "  İş   Notları " })
    expect(res.status).toBe(200)
    expect(db.tag.updateMany).toHaveBeenCalledWith({
      where: { id: "t1", userId: "me" },
      data: { name: "İş Notları", nameKey: "iş notları" },
    })
  })

  it("answers 404 for a tag of someone else", async () => {
    db.tag.updateMany.mockResolvedValue({ count: 0 })
    const res = await patch({ color: "red" })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: "Etiket bulunamadı." })
  })

  it("refuses a colour outside the palette", async () => {
    const res = await patch({ color: "#ff0000" })
    expect(res.status).toBe(400)
    expect(db.tag.updateMany).not.toHaveBeenCalled()
  })

  it("refuses a body with nothing to change", async () => {
    const res = await patch({})
    expect(res.status).toBe(400)
  })

  it("answers 409 when another tag already has the name", async () => {
    db.tag.updateMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      })
    )
    const res = await patch({ name: "iş" })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "Bu adda bir etiketin zaten var." })
  })

  it("refuses a cross-site request", async () => {
    const res = await patch({ color: "red" }, { "Sec-Fetch-Site": "cross-site" })
    expect(res.status).toBe(403)
    expect(db.tag.updateMany).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/tags/[tagId]", () => {
  it("deletes only within the caller's tags", async () => {
    db.tag.deleteMany.mockResolvedValue({ count: 1 })
    const res = await remove()
    expect(res.status).toBe(200)
    expect(db.tag.deleteMany).toHaveBeenCalledWith({ where: { id: "t1", userId: "me" } })
  })

  it("answers 404, never 403, for a tag of someone else", async () => {
    db.tag.deleteMany.mockResolvedValue({ count: 0 })
    const res = await remove()
    expect(res.status).toBe(404)
  })

  it("answers 401 without a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null)
    const res = await remove()
    expect(res.status).toBe(401)
    expect(db.tag.deleteMany).not.toHaveBeenCalled()
  })
})
