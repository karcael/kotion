import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { getAuthCookieOptions, startSession } from "@/lib/auth"
import { clientAddress, createRateLimiter } from "@/lib/rate-limit"
import { readJsonObject } from "@/lib/validation"

// Password guessing is slowed down two ways: per address and account, and per
// address overall. A successful login clears the per-account counter.
const WINDOW_MS = 15 * 60 * 1000
const accountLimiter = createRateLimiter({ limit: 8, windowMs: WINDOW_MS })
const addressLimiter = createRateLimiter({ limit: 40, windowMs: WINDOW_MS })

function tooManyAttempts(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "Çok fazla deneme yaptın. Lütfen birkaç dakika sonra tekrar dene." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  )
}

// Constant bcrypt hash used when no user is found so the response time does not
// reveal whether an email is registered (timing-based user enumeration).
const DUMMY_HASH =
  "$2b$12$K7DvwW522CXGcckgpuzsIOq5RIVL/Zq029kVm0P2tQB8QRLL1jiLW"

export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request)
    const email = body?.email
    const password = body?.password

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email ||
      !password
    ) {
      return NextResponse.json(
        { error: "E-posta ve şifre gerekli." },
        { status: 400 }
      )
    }

    const normalizedEmail = email.trim().toLowerCase()

    const address = clientAddress(request)
    const accountKey = `${address}|${normalizedEmail}`
    const byAddress = addressLimiter.hit(address)
    if (!byAddress.allowed) return tooManyAttempts(byAddress.retryAfterSeconds)
    const byAccount = accountLimiter.hit(accountKey)
    if (!byAccount.allowed) return tooManyAttempts(byAccount.retryAfterSeconds)

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    })

    // Run bcrypt.compare even when the user is missing to equalize timing.
    const isPasswordValid = await bcrypt.compare(
      password,
      user?.password ?? DUMMY_HASH
    )

    if (!user || !isPasswordValid) {
      return NextResponse.json(
        { error: "Geçersiz e-posta veya şifre." },
        { status: 401 }
      )
    }

    accountLimiter.reset(accountKey)

    const { token, sessionId } = await startSession(user, request)

    // A password change ends every session. If one was committed while this
    // sign-in was checking the old password, the record just created would
    // outlive it: compare again and take the record back.
    const current = await prisma.user.findUnique({
      where: { id: user.id },
      select: { password: true },
    })
    if (current?.password !== user.password) {
      await prisma.session.deleteMany({ where: { id: sessionId } })
      return NextResponse.json(
        { error: "Geçersiz e-posta veya şifre." },
        { status: 401 }
      )
    }

    const response = NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email },
    })

    response.cookies.set(getAuthCookieOptions(token))
    return response
  } catch (error) {
    console.error("Login error:", error)
    return NextResponse.json(
      { error: "Giriş sırasında bir hata oluştu." },
      { status: 500 }
    )
  }
}
