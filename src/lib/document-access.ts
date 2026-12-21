import type { Document } from "@prisma/client"
import { prisma } from "./prisma"
import {
  accessibleAncestorCount,
  canManageSharing,
  resolveRole,
  rootOwnerId,
  type ChainNode,
  type DocumentRole,
} from "./access-rules"

/** One page on the way from a document up to its root. */
interface ChainRow {
  id: string
  userId: string
  title: string
  icon: string | null
  isArchived: boolean
  collabRole: "EDITOR" | "VIEWER" | null
}

// Upper bound of the walk towards the root. Creation limits real trees to
// MAX_NESTING_DEPTH; this only stops a corrupted parent loop from spinning.
const CHAIN_WALK_LIMIT = 200

export interface AccessInfo {
  role: DocumentRole
  /** Number of pages above the document. 0 for a root page. */
  depth: number
  isArchived: boolean
  /** Owner of the tree (the root page) the document lives in. */
  rootOwnerId: string
  /** Only the tree owner may invite, list or remove people. */
  canManageSharing: boolean
  /** Ancestors the user may see, root first. Used for the breadcrumb. */
  ancestors: { id: string; title: string; icon: string | null }[]
  /** Archived pages directly above the document, nearest first. */
  archivedAncestors: { id: string; ownerId: string }[]
}

export interface DocumentWithAccess extends AccessInfo {
  /** The page record without its public link fields (omitted in prisma.ts). */
  document: Omit<Document, "publicToken" | "publicSince">
}

// Loads the page and all its ancestors in one query, together with the
// user's direct collaboration on each of them. First row is the page itself.
async function loadChain(documentId: string, userId: string) {
  return prisma.$queryRaw<ChainRow[]>`
    WITH RECURSIVE chain AS (
      SELECT d.id, d."parentId", d."userId", d.title, d.icon, d."isArchived",
             0 AS depth
      FROM "Document" d
      WHERE d.id = ${documentId}
      UNION ALL
      SELECT p.id, p."parentId", p."userId", p.title, p.icon, p."isArchived",
             c.depth + 1
      FROM "Document" p
      JOIN chain c ON p.id = c."parentId"
      WHERE c.depth < ${CHAIN_WALK_LIMIT}
    )
    SELECT chain.id, chain."userId", chain.title, chain.icon,
           chain."isArchived", col.role::text AS "collabRole"
    FROM chain
    LEFT JOIN "Collaborator" col
      ON col."documentId" = chain.id AND col."userId" = ${userId}
    ORDER BY chain.depth
  `
}

/**
 * What a user may do with a page: ownership, a direct collaboration, or a
 * grant inherited from any ancestor. Returns null when the page does not
 * exist or the user has no access to it (callers answer 404 in both cases, so
 * the existence of a page is not revealed).
 */
export async function getAccessInfo(
  documentId: string,
  userId: string
): Promise<AccessInfo | null> {
  const rows = await loadChain(documentId, userId)
  if (rows.length === 0) return null

  const chain: ChainNode[] = rows.map((r) => ({
    id: r.id,
    ownerId: r.userId,
    collabRole: r.collabRole,
  }))

  const role = resolveRole(chain, userId)
  if (!role) return null

  const visible = accessibleAncestorCount(chain, userId)
  const ancestors = rows
    .slice(1, visible + 1)
    .map((r) => ({ id: r.id, title: r.title, icon: r.icon }))
    .reverse()

  const archivedAncestors: AccessInfo["archivedAncestors"] = []
  for (const row of rows.slice(1)) {
    if (!row.isArchived) break
    archivedAncestors.push({ id: row.id, ownerId: row.userId })
  }

  return {
    role,
    depth: rows.length - 1,
    isArchived: rows[0].isArchived,
    rootOwnerId: rootOwnerId(chain),
    canManageSharing: canManageSharing(chain, userId),
    ancestors,
    archivedAncestors,
  }
}

/** Access information plus the full page record. */
export async function getDocumentWithAccess(
  documentId: string,
  userId: string
): Promise<DocumentWithAccess | null> {
  const access = await getAccessInfo(documentId, userId)
  if (!access) return null

  const document = await prisma.document.findUnique({
    where: { id: documentId },
  })
  if (!document) return null

  return { ...access, document }
}

/** Pages shared with the user through a direct collaboration. */
export async function getSharedDocuments(userId: string) {
  const collaborations = await prisma.collaborator.findMany({
    where: { userId },
    include: {
      document: {
        select: {
          id: true,
          title: true,
          icon: true,
          coverImage: true,
          isArchived: true,
          isFavorite: true,
          isPublished: true,
          parentId: true,
          createdAt: true,
          updatedAt: true,
          user: { select: { name: true, email: true } },
          _count: { select: { children: true } },
        },
      },
    },
  })

  return collaborations
    .filter((c) => !c.document.isArchived)
    .map((c) => ({
      ...c.document,
      role: c.role,
      ownerName: c.document.user.name,
    }))
}
