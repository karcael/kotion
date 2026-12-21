// Server side of the public link: finds the page behind a token and builds
// what a visitor may see (public-link.ts). Used by the public page and the
// public API routes. Server only: it talks to the database.
//
// A token that is malformed, unknown, switched off, or that belongs to a page
// in the trash (or under a trashed page) is answered the same way, as if the
// link did not exist. Only such misses are counted, per client address (IPv6
// per /64); once an address is over the limit its misses get "too many
// requests" for a while, so tokens cannot be guessed cheaply. A valid token
// is never refused: with 256-bit tokens the limit is defence in depth and
// must not lock readers out of the pages they were given. A malformed token
// is counted without a database query.
//
// The transformed content is cached for a few seconds per token and host
// (file and attachment requests would otherwise rebuild the page each time).
// The token and the trash state are still checked against the database on
// every request, so a link that is switched off or a page moved to the trash
// stops working at once.

import { prisma } from "./prisma"
import { addressBucket, clientAddress, createRateLimiter } from "./rate-limit"
import { publicFileKey } from "./public-file-key"
import {
  appHostnames,
  buildPublicDocument,
  isPublicTokenFormat,
  publicReferences,
  type HeaderSource,
  type PublicBuild,
} from "./public-link"

/** Misses allowed per client address within the window. */
const MISS_LIMIT = 30
const MISS_WINDOW_MS = 15 * 60 * 1000

/** How long a built page is reused while the page itself is unchanged. */
const BUILD_TTL_MS = 10 * 1000
/** Most built pages kept at once; the oldest are evicted first. */
const BUILD_CACHE_LIMIT = 64

// Upper bound of the walk towards the root; same as document-access.ts.
const CHAIN_WALK_LIMIT = 200

type Limiter = ReturnType<typeof createRateLimiter>

interface CachedBuild {
  documentId: string
  /** contentVersion and updatedAt of the page the build was made from. */
  version: string
  expiresAt: number
  build: PublicBuild
}

// One limiter and one cache for the page and every public route. Kept on
// globalThis because each route is bundled on its own and would otherwise
// get its own copy of this module's state.
const globalForPublic = globalThis as unknown as {
  kotionPublicLinkMisses?: Limiter
  kotionPublicBuilds?: Map<string, CachedBuild>
}
const misses: Limiter = (globalForPublic.kotionPublicLinkMisses ??= createRateLimiter({
  limit: MISS_LIMIT,
  windowMs: MISS_WINDOW_MS,
}))
const builds: Map<string, CachedBuild> = (globalForPublic.kotionPublicBuilds ??= new Map())

export type PublicLookup =
  | { status: "ok"; documentId: string; build: PublicBuild }
  | { status: "not-found" }
  | { status: "rate-limited"; retryAfterSeconds: number }

/**
 * The public page behind `token`, built for a visitor. `headers` are the
 * request's headers: they name the client address (Cloudflare's
 * CF-Connecting-IP behind the tunnel; the app itself only listens on
 * 127.0.0.1) and the host, whose links are removed from the content.
 */
export async function lookupPublicDocument(
  token: unknown,
  headers: HeaderSource
): Promise<PublicLookup> {
  const miss = (): PublicLookup => {
    if (typeof token === "string") forgetBuilds(token)
    const counted = misses.hit(addressBucket(clientAddress({ headers })))
    return counted.allowed
      ? { status: "not-found" }
      : { status: "rate-limited", retryAfterSeconds: counted.retryAfterSeconds }
  }

  if (!isPublicTokenFormat(token)) return miss()

  const link = await prisma.publicLink.findUnique({
    where: { token },
    select: {
      document: {
        select: { id: true, isArchived: true, contentVersion: true, updatedAt: true },
      },
    },
  })
  const page = link?.document
  if (!page || page.isArchived) return miss()
  if (await hasArchivedAncestor(page.id)) return miss()

  const appHosts = appHostnames(headers)
  const cacheKey = `${token}\n${appHosts.join(",")}`
  const version = `${page.contentVersion}:${page.updatedAt.getTime()}`
  const cached = builds.get(cacheKey)
  if (
    cached &&
    cached.documentId === page.id &&
    cached.version === version &&
    cached.expiresAt > Date.now()
  ) {
    return { status: "ok", documentId: page.id, build: cached.build }
  }

  const build = await buildPage(page.id, token, appHosts)
  // Switched off or deleted since the first query.
  if (!build) return miss()

  builds.delete(cacheKey)
  builds.set(cacheKey, { documentId: page.id, version, expiresAt: Date.now() + BUILD_TTL_MS, build })
  while (builds.size > BUILD_CACHE_LIMIT) {
    const oldest = builds.keys().next().value
    if (oldest === undefined) break
    builds.delete(oldest)
  }
  return { status: "ok", documentId: page.id, build }
}

/** Drops the cached builds of a token that no longer leads to a page. */
function forgetBuilds(token: string): void {
  for (const key of builds.keys()) {
    if (key.startsWith(`${token}\n`)) builds.delete(key)
  }
}

/** Loads the page's content and what it refers to, and builds it. */
async function buildPage(
  documentId: string,
  token: string,
  appHosts: string[]
): Promise<PublicBuild | null> {
  const document = await prisma.document.findFirst({
    where: { id: documentId, publicLink: { is: { token } } },
    select: { title: true, icon: true, coverImage: true, content: true },
  })
  if (!document) return null

  const refs = publicReferences(document.content)
  const [children, ownAttachments] = await Promise.all([
    refs.pages.length > 0
      ? prisma.document.findMany({
          where: { id: { in: refs.pages }, parentId: documentId, isArchived: false },
          select: { id: true, title: true, icon: true },
        })
      : [],
    refs.attachments.length > 0
      ? prisma.attachment.findMany({
          where: { id: { in: refs.attachments }, documentId },
          select: { id: true },
        })
      : [],
  ])

  return buildPublicDocument(document, {
    token,
    appHosts,
    childPages: new Map(children.map((c) => [c.id, { title: c.title, icon: c.icon }])),
    ownAttachments: new Set(ownAttachments.map((a) => a.id)),
    fileKey: (uploadPath) => publicFileKey(token, uploadPath),
  })
}

/** True when any page above the document is in the trash. */
async function hasArchivedAncestor(documentId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ archived: boolean | null }[]>`
    WITH RECURSIVE chain AS (
      SELECT d.id, d."parentId", d."isArchived", 0 AS depth
      FROM "Document" d
      WHERE d.id = ${documentId}
      UNION ALL
      SELECT p.id, p."parentId", p."isArchived", c.depth + 1
      FROM "Document" p
      JOIN chain c ON p.id = c."parentId"
      WHERE c.depth < ${CHAIN_WALK_LIMIT}
    )
    SELECT bool_or(chain."isArchived") AS archived FROM chain
  `
  return rows[0]?.archived === true
}

/**
 * Logs an error of the public path without its message: Prisma puts the
 * query arguments, and so the token, into its messages. Name and error code
 * are enough to find the cause in the server log.
 */
export function logPublicError(context: string, error: unknown): void {
  const name = error instanceof Error ? error.name : typeof error
  const code =
    error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string"
      ? ` ${(error as { code: string }).code}`
      : ""
  console.error(`${context}: ${name}${code}`)
}
