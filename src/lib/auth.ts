import { cookies } from "next/headers"
import { prisma } from "./prisma"
import {
  AUTH_COOKIE_NAME,
  sessionCookieOptions,
  signSessionToken,
  verifySessionToken,
} from "./session-token"

export { AUTH_COOKIE_NAME }

export const createToken = signSessionToken
export const verifyToken = verifySessionToken
export const getAuthCookieOptions = sessionCookieOptions

/** Resolves the signed-in user from the session cookie, or null. */
export async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value

  if (!token) return null

  const payload = await verifySessionToken(token)
  if (!payload) return null

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, name: true, email: true, image: true },
  })

  return user
}
