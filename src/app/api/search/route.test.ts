import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@prisma/client"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: vi.fn() } }))

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { GET } from "./route"

const queryRaw = vi.mocked(prisma.$queryRaw)

const search = (query: string) => GET(new Request(`http://localhost/api/search?${query}`))

// The statement the route sent, rebuilt from the tagged template call.
function sentSql() {
  const [strings, ...values] = queryRaw.mock.calls[0] as unknown as [
    TemplateStringsArray,
    ...unknown[],
  ]
  return Prisma.sql(strings, ...values)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  queryRaw.mockResolvedValue([
    { id: "p1", title: "Plan", icon: null, parentId: null, contentText: "Haftalık plan notu" },
  ] as never)
})

describe("GET /api/search", () => {
  it("answers an empty list without text and without a tag", async () => {
    const res = await search("q=%20%20")
    expect(await res.json()).toEqual([])
    expect(queryRaw).not.toHaveBeenCalled()
  })

  it("searches text as before, without a tag condition", async () => {
    const res = await search("q=plan")
    const body = await res.json()
    expect(body[0]).toMatchObject({ id: "p1", matchedIn: "content" })
    const sql = sentSql()
    expect(sql.sql).toContain("LIKE")
    expect(sql.sql).not.toContain("DocumentTag")
    expect(sql.values).toContain("%plan%")
  })

  it("lists a tag's pages without text, limited to the caller's own tag", async () => {
    const res = await search("tag=t1")
    const body = await res.json()
    expect(body[0]).toMatchObject({ id: "p1", snippet: null, matchedIn: "title" })
    const sql = sentSql()
    expect(sql.sql).toContain('"DocumentTag"')
    expect(sql.sql).not.toContain("LIKE")
    expect(sql.values).toEqual(expect.arrayContaining(["t1", "me"]))
  })

  it("combines text and tag", async () => {
    await search("q=plan&tag=t1")
    const sql = sentSql()
    expect(sql.sql).toContain("LIKE")
    expect(sql.sql).toContain('"DocumentTag"')
  })
})
