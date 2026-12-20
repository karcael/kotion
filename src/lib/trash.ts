import { prisma } from "./prisma"
import { TRASH_RETENTION_DAYS } from "./trash-policy"

const DAY_MS = 24 * 60 * 60 * 1000
const SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000

let lastSweep = 0

/**
 * Deletes pages that have been in the trash longer than the retention
 * period. Runs at most every few hours, triggered by ordinary requests (the
 * app has no scheduler of its own), and never fails the request that
 * triggered it.
 *
 * Pages trashed before `archivedAt` existed have no timestamp; they get one
 * now, so their retention period starts with the first sweep instead of
 * deleting old trash the moment this code is deployed.
 */
export async function sweepTrash(now: Date = new Date()): Promise<void> {
  if (now.getTime() - lastSweep < SWEEP_INTERVAL_MS) return
  lastSweep = now.getTime()

  try {
    await prisma.document.updateMany({
      where: { isArchived: true, archivedAt: null },
      data: { archivedAt: now },
    })

    const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS)
    // Archiving cascades to every page below, so a whole trashed subtree
    // carries timestamps at or before its top page's and goes together.
    // No ownership check is needed here: archiveVerdict() already refuses to
    // put another person's pages in the trash unless the tree owner does it,
    // so nothing reaches this point against its owner's rules.
    const result = await prisma.document.deleteMany({
      where: { isArchived: true, archivedAt: { lt: cutoff } },
    })
    if (result.count > 0) {
      console.log(`Trash sweep: permanently deleted ${result.count} page(s).`)
    }
  } catch (error) {
    console.error("Trash sweep error:", error)
  }
}
