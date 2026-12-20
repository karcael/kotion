// Authorization rules for the page tree, as pure functions over the chain of
// pages from a document up to its root. The database lookup that builds the
// chain lives in document-access.ts.
//
// Vocabulary: a page belongs to the user who created it (`ownerId`), but it
// lives in the tree of its root page. The owner of the root page is the "tree
// owner": the person whose workspace the tree is.

export type DocumentRole = "OWNER" | "EDITOR" | "VIEWER"

export interface ChainNode {
  id: string
  ownerId: string
  /** The requesting user's direct collaboration on this page, if any. */
  collabRole: "EDITOR" | "VIEWER" | null
}

/** Pages can be nested this deep. Checked when a page is created. */
export const MAX_NESTING_DEPTH = 50

const RANK: Record<DocumentRole, number> = { VIEWER: 1, EDITOR: 2, OWNER: 3 }

function grantAt(node: ChainNode, userId: string): DocumentRole | null {
  if (node.ownerId === userId) return "OWNER"
  return node.collabRole
}

/**
 * Effective role of a user on the first page of the chain: the highest grant
 * found on the page or on any of its ancestors. A lower grant closer to the
 * page never reduces a higher one inherited from above.
 */
export function resolveRole(
  chain: ChainNode[],
  userId: string
): DocumentRole | null {
  let best: DocumentRole | null = null
  for (const node of chain) {
    const grant = grantAt(node, userId)
    if (grant && (!best || RANK[grant] > RANK[best])) best = grant
  }
  return best
}

/** Owner of the tree the page lives in. */
export function rootOwnerId(chain: ChainNode[]): string {
  return chain[chain.length - 1].ownerId
}

/**
 * How many ancestors (counted from the parent upwards) the user may see.
 * Everything below the topmost page that grants access is visible; pages
 * above it stay hidden, so a breadcrumb never leaks their titles.
 */
export function accessibleAncestorCount(
  chain: ChainNode[],
  userId: string
): number {
  for (let i = chain.length - 1; i >= 1; i--) {
    if (grantAt(chain[i], userId)) return i
  }
  return 0
}

/**
 * Sharing (inviting, changing or removing people) is decided by the tree
 * owner only. A collaborator who creates a page inside someone else's tree
 * owns that page but cannot open the tree to third parties through it.
 */
export function canManageSharing(chain: ChainNode[], userId: string): boolean {
  return rootOwnerId(chain) === userId
}

export type DeletionVerdict = "ok" | "not-archived" | "foreign-pages"

/**
 * Whether a page and everything under it may be deleted for good.
 * `subtreeOwnerIds` lists the owner of every page that would be deleted.
 */
export function deletionVerdict(input: {
  requesterId: string
  rootOwnerId: string
  isArchived: boolean
  subtreeOwnerIds: string[]
}): DeletionVerdict {
  // Permanent deletion only ever happens from the trash.
  if (!input.isArchived) return "not-archived"
  // The tree owner may clear anything inside their own tree.
  if (input.requesterId === input.rootOwnerId) return "ok"
  // Anyone else may only delete pages that are all their own.
  const foreign = input.subtreeOwnerIds.some((id) => id !== input.requesterId)
  return foreign ? "foreign-pages" : "ok"
}

/**
 * Whether a page and everything under it may be moved to the trash. The
 * trash is emptied automatically after the retention period, so trashing is
 * a delayed permanent deletion and follows the same ownership rule: only the
 * tree owner may send other people's pages there.
 */
export function archiveVerdict(input: {
  requesterId: string
  rootOwnerId: string
  subtreeOwnerIds: string[]
}): "ok" | "foreign-pages" {
  if (input.requesterId === input.rootOwnerId) return "ok"
  const foreign = input.subtreeOwnerIds.some((id) => id !== input.requesterId)
  return foreign ? "foreign-pages" : "ok"
}

export type RestoreVerdict = "ok" | "parent-archived"

/**
 * Restoring a page also restores its archived ancestors, which is only
 * allowed for ancestors the requester owns (or for the tree owner).
 */
export function restoreVerdict(input: {
  requesterId: string
  rootOwnerId: string
  archivedAncestorOwnerIds: string[]
}): RestoreVerdict {
  if (input.requesterId === input.rootOwnerId) return "ok"
  const foreign = input.archivedAncestorOwnerIds.some(
    (id) => id !== input.requesterId
  )
  return foreign ? "parent-archived" : "ok"
}
