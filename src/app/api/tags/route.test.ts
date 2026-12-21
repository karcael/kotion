import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: vi.fn(),
    tag: { count: vi.fn(), create: vi.fn() },
  }
  return {
    prisma: {
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
      __tx: tx,
    },
  }
})

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { MAX_TAGS_PER_USER } from "@/lib/tag-rules"
import { POST } from "./route"

const tx = (prisma as unknown as {
  __tx: {
    $executeRaw: ReturnType<typeof vi.fn>
    tag: { count: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> }
  }
}).__tx

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  tx.tag.count.mockResolvedValue(3)
  tx.tag.create.mockImplementation(async ({ data }: { data: { name: string; color: string } }) => ({
    id: "t9",
    name: data.name,
    color: data.color,
  }))
})

describe("POST /api/tags", () => {
  it("creates the tag after taking the caller's lock, then counting", async () => {
    const order: string[] = []
    tx.$executeRaw.mockImplementation(async () => order.push("lock"))
    tx.tag.count.mockImplementation(async () => {
      order.push("count")
      return 3
    })
    tx.tag.create.mockImplementation(async () => {
      order.push("create")
      return { id: "t9", name: "Okul", color: "blue" }
    })
    const res = await post({ name: "Okul" })
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ id: "t9", name: "Okul", color: "blue", pageCount: 0 })
    // Two requests at once wait for each other, so the count cannot be stale.
    expect(order).toEqual(["lock", "count", "create"])
    expect(tx.tag.count).toHaveBeenCalledWith({ where: { userId: "me" } })
  })

  it("refuses a tag over the limit", async () => {
    tx.tag.count.mockResolvedValue(MAX_TAGS_PER_USER)
    const res = await post({ name: "Fazla" })
    expect(res.status).toBe(409)
    expect(tx.tag.create).not.toHaveBeenCalled()
  })

  it("answers a duplicate name with 409", async () => {
    tx.tag.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      })
    )
    const res = await post({ name: "Okul" })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "Bu adda bir etiketin zaten var." })
  })

  it("answers 500 for other errors", async () => {
    tx.tag.create.mockRejectedValue(new Error("db down"))
    vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await post({ name: "Okul" })
    expect(res.status).toBe(500)
  })
})
