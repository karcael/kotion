import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/auth", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: vi.fn(),
    document: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn() },
  },
}))

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { GET, PATCH } from "./route"

const db = prisma as unknown as {
  $queryRaw: ReturnType<typeof vi.fn>
  document: {
    findUnique: ReturnType<typeof vi.fn>
    findUniqueOrThrow: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
  }
}

const PAGE = "page1"
// The page has a public link. Its token is the owner's secret and must not
// appear in any page answer, which collaborators receive as well.
const TOKEN = "S".repeat(43)

const record = () => ({
  id: PAGE,
  title: "Sayfa",
  content: { type: "doc", content: [] },
  contentText: "",
  contentVersion: 3,
  icon: null,
  coverImage: null,
  isArchived: false,
  archivedAt: null,
  isFavorite: false,
  isPublished: false,
  showOutline: false,
  position: 0,
  lastEditedAt: null,
  parentId: null,
  userId: "me",
  createdAt: new Date(0),
  updatedAt: new Date(0),
})

// Like Prisma: relations only come back when the query asks for them.
function withRequestedRelations(args: { include?: Record<string, unknown>; select?: Record<string, unknown> }) {
  const row: Record<string, unknown> = record()
  if (args.include?.publicLink || args.select?.publicLink) {
    row.publicLink = { token: TOKEN, documentId: PAGE, createdAt: new Date(0) }
  }
  return row
}

const params = { params: Promise.resolve({ documentId: PAGE }) }

function expectNoToken(body: unknown) {
  expect(body).not.toHaveProperty("publicLink")
  expect(body).not.toHaveProperty("publicToken")
  expect(JSON.stringify(body)).not.toContain(TOKEN)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({
    id: "me",
    name: "Ben",
    email: "ben@example.com",
    image: null,
  } as Awaited<ReturnType<typeof getSession>>)
  db.$queryRaw.mockResolvedValue([
    { id: PAGE, userId: "me", title: "Sayfa", icon: null, isArchived: false, collabRole: null },
  ])
  db.document.findUnique.mockImplementation(async (args) => withRequestedRelations(args))
  db.document.findUniqueOrThrow.mockImplementation(async (args) => withRequestedRelations(args))
  db.document.update.mockImplementation(async (args) => withRequestedRelations(args))
})

describe("page answers never carry the public link token", () => {
  it("GET /api/documents/[documentId]", async () => {
    const res = await GET(new Request(`http://localhost/api/documents/${PAGE}`), params)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.id).toBe(PAGE)
    expectNoToken(body)
  })

  it("PATCH /api/documents/[documentId]", async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/documents/${PAGE}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Yeni Başlık" }),
      }),
      params
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.id).toBe(PAGE)
    expectNoToken(body)
    expect(db.document.update).toHaveBeenCalledTimes(1)
  })
})
