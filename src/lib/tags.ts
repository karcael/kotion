// Database side of personal tags. A tag is only ever read through its owner's
// id, and pages are only counted or listed while the owner can still read
// them and they are not in the trash. Pure rules live in tag-rules.ts.

import { Prisma } from "@prisma/client"
import { prisma } from "./prisma"
import { sortTags } from "./tag-rules"

export interface TagSummary {
  id: string
  name: string
  color: string
  /** Pages with this tag that the user can read now, trash excluded. */
  pageCount: number
}

export interface TaggedPage {
  id: string
  title: string
  icon: string | null
  parentId: string | null
}

/** Most pages one tag lists at once (sidebar). */
export const TAG_PAGE_LIST_LIMIT = 200

/**
 * The `reachable` common table expression: ids of every page the user can
 * read. Their own pages, pages shared with them directly and everything below
 * those, the same set the access rules grant (see access-rules.ts). Use it
 * after `WITH RECURSIVE`.
 */
export function readablePagesCte(userId: string): Prisma.Sql {
  return Prisma.sql`
    reachable AS (
      SELECT d.id FROM "Document" d WHERE d."userId" = ${userId}
      UNION
      SELECT c."documentId" FROM "Collaborator" c WHERE c."userId" = ${userId}
      UNION
      SELECT child.id
      FROM "Document" child
      JOIN reachable r ON child."parentId" = r.id
    )
  `
}

function queryTags(userId: string, tagId?: string) {
  return prisma.$queryRaw<TagSummary[]>`
    WITH RECURSIVE ${readablePagesCte(userId)}
    SELECT t.id, t.name, t.color,
           (
             SELECT count(*)::int
             FROM "DocumentTag" dt
             JOIN "Document" d ON d.id = dt."documentId"
             JOIN reachable r ON r.id = d.id
             WHERE dt."tagId" = t.id AND d."isArchived" = false
           ) AS "pageCount"
    FROM "Tag" t
    WHERE t."userId" = ${userId}
    ${tagId === undefined ? Prisma.empty : Prisma.sql`AND t.id = ${tagId}`}
  `
}

/** The user's tags with page counts, in Turkish alphabetical order. */
export async function listUserTags(userId: string): Promise<TagSummary[]> {
  return sortTags(await queryTags(userId))
}

/** One of the user's tags with its page count, or null if it is not theirs. */
export async function findUserTag(userId: string, tagId: string): Promise<TagSummary | null> {
  const rows = await queryTags(userId, tagId)
  return rows[0] ?? null
}

/** Pages with the tag that the user can read now, trash excluded. */
export async function listTaggedPages(userId: string, tagId: string): Promise<TaggedPage[]> {
  return prisma.$queryRaw<TaggedPage[]>`
    WITH RECURSIVE ${readablePagesCte(userId)}
    SELECT d.id, d.title, d.icon, d."parentId"
    FROM "DocumentTag" dt
    JOIN "Tag" t ON t.id = dt."tagId"
    JOIN "Document" d ON d.id = dt."documentId"
    JOIN reachable r ON r.id = d.id
    WHERE dt."tagId" = ${tagId}
      AND t."userId" = ${userId}
      AND d."isArchived" = false
    ORDER BY coalesce(d."lastEditedAt", d."updatedAt") DESC, d.id
    LIMIT ${TAG_PAGE_LIST_LIMIT}
  `
}

/** The user's own tags on one page, in Turkish alphabetical order. */
export async function listPageTags(userId: string, documentId: string) {
  const rows = await prisma.documentTag.findMany({
    where: { documentId, tag: { userId } },
    select: { tag: { select: { id: true, name: true, color: true } } },
  })
  return sortTags(rows.map((r) => r.tag))
}

/** True for the error a unique index raises (same tag name twice). */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  )
}

/**
 * True for the error a foreign key raises: a row it points to (a tag, a
 * page) was deleted while the request ran.
 */
export function isForeignKeyViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003"
  )
}
