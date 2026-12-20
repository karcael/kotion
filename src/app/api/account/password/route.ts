import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { getAuthCookieOptions, getSessionContext, startSession } from "@/lib/auth"
import { createRateLimiter } from "@/lib/rate-limit"
import {
  PASSWORD_MIN_LENGTH,
  isValidPassword,
  readJsonObject,
} from "@/lib/validation"

// Guessing the current password from a signed-in browser is limited like
// guessing it on the login page.
const limiter = createRateLimiter({ limit: 8, windowMs: 15 * 60 * 1000 })

/**
 * Changes the password and ends every session of the user, including copies
 * of this browser's own cookie. This browser gets a fresh session in the same
 * transaction, so it stays signed in.
 */
export async function POST(request: Request) {
  try {
    const context = await getSessionContext()
    if (!context) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 })
    }
    const { user } = context

    const body = await readJsonObject(request)
    const currentPassword = body?.currentPassword
    const newPassword = body?.newPassword
    if (typeof currentPassword !== "string" || currentPassword.length === 0) {
      return NextResponse.json({ error: "Mevcut şifreni gir." }, { status: 400 })
    }
    if (!isValidPassword(newPassword)) {
      return NextResponse.json(
        { error: `Yeni şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalı.` },
        { status: 400 }
      )
    }

    // Keyed by session, so someone holding another session cannot lock the
    // user out of changing the password.
    const limitKey = `${user.id}|${context.sessionId}`
    const attempt = limiter.hit(limitKey)
    if (!attempt.allowed) {
      return NextResponse.json(
        { error: "Çok fazla deneme yaptın. Lütfen birkaç dakika sonra tekrar dene." },
        { status: 429, headers: { "Retry-After": String(attempt.retryAfterSeconds) } }
      )
    }

    const stored = await prisma.user.findUnique({
      where: { id: user.id },
      select: { password: true },
    })
    if (!stored || !(await bcrypt.compare(currentPassword, stored.password))) {
      return NextResponse.json({ error: "Mevcut şifren yanlış." }, { status: 400 })
    }
    limiter.reset(limitKey)

    if (newPassword === currentPassword) {
      return NextResponse.json(
        { error: "Yeni şifren mevcut şifrenden farklı olmalı." },
        { status: 400 }
      )
    }

    const hashed = await bcrypt.hash(newPassword, 12)
    const { token } = await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { password: hashed } })
      await tx.session.deleteMany({ where: { userId: user.id } })
      return startSession(user, request, { startedAt: context.startedAt, db: tx })
    })

    const response = NextResponse.json({ success: true })
    response.cookies.set(getAuthCookieOptions(token))
    return response
  } catch (error) {
    console.error("Password change error:", error)
    return NextResponse.json(
      { error: "Şifre değiştirilirken bir hata oluştu." },
      { status: 500 }
    )
  }
}
