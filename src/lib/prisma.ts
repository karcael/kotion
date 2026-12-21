import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  })
  return new PrismaClient({
    adapter,
    // The public link token is a secret of the page's owner. Left out of
    // every query result by default, so routes that return whole page
    // records (GET and PATCH /api/documents/[id]) never hand it to
    // collaborators; the public-link route selects it explicitly.
    omit: { document: { publicToken: true, publicSince: true } },
  })
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma
}
