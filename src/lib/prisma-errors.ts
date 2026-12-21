// Recognises the database errors that routes answer on their own instead of
// with a 500: the loser of a race on a unique index, and a row that was
// deleted while the request ran.

import { Prisma } from "@prisma/client"

/** True for the error a unique index raises (same tag name twice, a second public link). */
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
