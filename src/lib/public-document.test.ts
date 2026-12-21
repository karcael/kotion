import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("./prisma", () => ({
  prisma: {
    publicLink: { findUnique: vi.fn() },
    document: { findFirst: vi.fn(), findMany: vi.fn() },
    attachment: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))

import { prisma } from "./prisma"
import { lookupPublicDocument } from "./public-document"
import { publicFileKey } from "./public-file-key"
import { publicFileName } from "./public-link"

const db = prisma as unknown as {
  publicLink: { findUnique: ReturnType<typeof vi.fn> }
  document: {
    findFirst: ReturnType<typeof vi.fn>
    findMany: ReturnType<typeof vi.fn>
  }
  attachment: { findMany: ReturnType<typeof vi.fn> }
  $queryRaw: ReturnType<typeof vi.fn>
}

const VALID = "V".repeat(43)
const UNKNOWN = "U".repeat(43)
// The miss limit of public-document.ts.
const MISS_LIMIT = 30

// The limiter and the cache live for the whole test file, so every test
// uses its own client address and, where it matters, its own token.
let addressCounter = 0
const newAddress = () => `198.51.100.${++addressCounter}`
const headersFor = (address: string, host = "notes.example.com") => ({
  get: (name: string) =>
    ({ "cf-connecting-ip": address, host } as Record<string, string>)[name.toLowerCase()] ?? null,
})

let tokenCounter = 0
const newToken = () => `T${String(++tokenCounter).padStart(42, "0")}`

interface Page {
  id: string
  token: string
  isArchived?: boolean
  contentVersion?: number
  updatedAt?: Date
  content?: unknown
}

let pages: Page[] = []

beforeEach(() => {
  vi.clearAllMocks()
  pages = [{ id: "page1", token: VALID }]
  db.publicLink.findUnique.mockImplementation(async ({ where }: { where: { token: string } }) => {
    const page = pages.find((p) => p.token === where.token)
    if (!page) return null
    return {
      document: {
        id: page.id,
        isArchived: page.isArchived ?? false,
        contentVersion: page.contentVersion ?? 0,
        updatedAt: page.updatedAt ?? new Date(0),
      },
    }
  })
  db.document.findFirst.mockImplementation(
    async ({ where }: { where: { id: string; publicLink: { is: { token: string } } } }) => {
      const page = pages.find((p) => p.id === where.id && p.token === where.publicLink.is.token)
      if (!page) return null
      return {
        title: "Sayfa",
        icon: null,
        coverImage: "/api/files/u1/cover.png",
        content: page.content ?? {
          type: "doc",
          content: [
            { type: "pageLink", attrs: { pageId: "child1" } },
            { type: "attachment", attrs: { attachmentId: "att1" } },
          ],
        },
      }
    }
  )
  db.document.findMany.mockResolvedValue([{ id: "child1", title: "Alt", icon: null }])
  db.attachment.findMany.mockResolvedValue([{ id: "att1" }])
  db.$queryRaw.mockResolvedValue([{ archived: false }])
})

afterEach(() => {
  vi.useRealTimers()
})

describe("lookupPublicDocument", () => {
  it("builds the page for a valid token", async () => {
    const lookup = await lookupPublicDocument(VALID, headersFor(newAddress()))
    expect(lookup.status).toBe("ok")
    if (lookup.status !== "ok") return
    expect(lookup.documentId).toBe("page1")
    expect(lookup.build.document.coverImage).toBe(
      `/api/public/${VALID}/files/${publicFileName(publicFileKey(VALID, "u1/cover.png"), "u1/cover.png")}`
    )
    // Page links are looked up like sub-pages: direct, untrashed children.
    expect(db.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["child1"] }, parentId: "page1", isArchived: false },
      })
    )
  })

  it("counts malformed tokens as misses without asking the database", async () => {
    const address = newAddress()
    for (let i = 0; i < MISS_LIMIT; i++) {
      expect((await lookupPublicDocument("short", headersFor(address))).status).toBe("not-found")
    }
    const limited = await lookupPublicDocument(["x"], headersFor(address))
    expect(limited.status).toBe("rate-limited")
    if (limited.status === "rate-limited") expect(limited.retryAfterSeconds).toBeGreaterThan(0)
    expect(db.publicLink.findUnique).not.toHaveBeenCalled()
  })

  it("always answers a valid token, also for an address over the miss limit", async () => {
    const address = newAddress()
    for (let i = 0; i < MISS_LIMIT + 5; i++) await lookupPublicDocument(UNKNOWN, headersFor(address))
    expect((await lookupPublicDocument(UNKNOWN, headersFor(address))).status).toBe("rate-limited")
    expect((await lookupPublicDocument(VALID, headersFor(address))).status).toBe("ok")
    // Only misses are refused: another address is not affected.
    expect((await lookupPublicDocument(UNKNOWN, headersFor(newAddress()))).status).toBe("not-found")
  })

  it("never counts a valid token, however often it is used", async () => {
    const address = newAddress()
    for (let i = 0; i < MISS_LIMIT * 2; i++) await lookupPublicDocument(VALID, headersFor(address))
    expect((await lookupPublicDocument(UNKNOWN, headersFor(address))).status).toBe("not-found")
  })

  it("counts IPv6 clients per /64", async () => {
    for (let i = 0; i < MISS_LIMIT; i++) {
      await lookupPublicDocument(UNKNOWN, headersFor(`2001:db8:77:1::${(i + 1).toString(16)}`))
    }
    expect((await lookupPublicDocument(UNKNOWN, headersFor("2001:db8:77:1:ffff::1"))).status).toBe(
      "rate-limited"
    )
    expect((await lookupPublicDocument(UNKNOWN, headersFor("2001:db8:77:2::1"))).status).toBe(
      "not-found"
    )
  })

  it("answers a page in the trash or under a trashed page like an unknown link", async () => {
    const trashed = newToken()
    const below = newToken()
    pages.push({ id: "trashed", token: trashed, isArchived: true }, { id: "below", token: below })
    db.$queryRaw.mockResolvedValue([{ archived: true }])
    expect((await lookupPublicDocument(trashed, headersFor(newAddress()))).status).toBe("not-found")
    expect((await lookupPublicDocument(below, headersFor(newAddress()))).status).toBe("not-found")
  })
})

describe("the build cache", () => {
  it("reuses the build while the page is unchanged and the entry is young", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const token = newToken()
    pages.push({ id: "cached", token })
    const address = newAddress()

    await lookupPublicDocument(token, headersFor(address))
    await lookupPublicDocument(token, headersFor(address))
    expect(db.document.findFirst).toHaveBeenCalledTimes(1)
    // The token and the trash are checked against the database every time.
    expect(db.publicLink.findUnique).toHaveBeenCalledTimes(2)
    expect(db.$queryRaw).toHaveBeenCalledTimes(2)

    vi.advanceTimersByTime(11_000)
    await lookupPublicDocument(token, headersFor(address))
    expect(db.document.findFirst).toHaveBeenCalledTimes(2)
  })

  it("rebuilds when the page changes", async () => {
    const token = newToken()
    const page: Page = { id: "changing", token, contentVersion: 1 }
    pages.push(page)
    await lookupPublicDocument(token, headersFor(newAddress()))
    page.contentVersion = 2
    await lookupPublicDocument(token, headersFor(newAddress()))
    page.updatedAt = new Date(5_000)
    await lookupPublicDocument(token, headersFor(newAddress()))
    expect(db.document.findFirst).toHaveBeenCalledTimes(3)
  })

  it("keeps a separate build per host, since links to the host are removed", async () => {
    const token = newToken()
    pages.push({ id: "hosts", token })
    await lookupPublicDocument(token, headersFor(newAddress(), "a.example"))
    await lookupPublicDocument(token, headersFor(newAddress(), "b.example"))
    expect(db.document.findFirst).toHaveBeenCalledTimes(2)
  })

  it("stops serving a switched-off link at once", async () => {
    const token = newToken()
    const page: Page = { id: "off", token }
    pages.push(page)
    expect((await lookupPublicDocument(token, headersFor(newAddress()))).status).toBe("ok")
    page.token = newToken()
    expect((await lookupPublicDocument(token, headersFor(newAddress()))).status).toBe("not-found")
  })

  it("stops serving a page moved to the trash at once", async () => {
    const token = newToken()
    const page: Page = { id: "totrash", token }
    pages.push(page)
    expect((await lookupPublicDocument(token, headersFor(newAddress()))).status).toBe("ok")
    page.isArchived = true
    expect((await lookupPublicDocument(token, headersFor(newAddress()))).status).toBe("not-found")
  })
})
