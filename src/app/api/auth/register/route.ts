import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getAuthCookieOptions, startSession } from "@/lib/auth"
import { clientAddress, createRateLimiter } from "@/lib/rate-limit"
import {
  PASSWORD_MIN_LENGTH,
  cleanName,
  isValidEmail,
  isValidPassword,
  readJsonObject,
} from "@/lib/validation"

// Ten registration attempts per address per hour.
const registerLimiter = createRateLimiter({ limit: 10, windowMs: 60 * 60 * 1000 })

/**
 * Registration is closed unless REGISTRATION_OPEN=true. While closed, an
 * account can be created only for an e-mail address that has a pending
 * invitation, or when the instance has no users yet (first-run setup).
 */
async function mayRegister(email: string): Promise<boolean> {
  if (process.env.REGISTRATION_OPEN === "true") return true

  const invitation = await prisma.invitation.findFirst({
    where: { email, status: "PENDING" },
    select: { id: true },
  })
  if (invitation) return true

  return (await prisma.user.count()) === 0
}

export async function POST(request: Request) {
  try {
    const limit = registerLimiter.hit(clientAddress(request))
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Çok fazla deneme yaptın. Lütfen daha sonra tekrar dene." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      )
    }

    const body = await readJsonObject(request)
    if (!body) {
      return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 })
    }

    const name = cleanName(body.name)
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
    const password = body.password

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Lütfen tüm alanları doldur." },
        { status: 400 }
      )
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Geçerli bir e-posta adresi gir." },
        { status: 400 }
      )
    }

    if (!isValidPassword(password)) {
      return NextResponse.json(
        { error: `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalı.` },
        { status: 400 }
      )
    }

    if (!(await mayRegister(email))) {
      return NextResponse.json(
        {
          error:
            "Kayıt yalnızca davet edilen e-posta adreslerine açık. Davet edildiğin adresle kaydolmayı dene.",
        },
        { status: 403 }
      )
    }

    const existingUser = await prisma.user.findUnique({ where: { email } })

    if (existingUser) {
      return NextResponse.json(
        { error: "Bu e-posta adresi zaten kullanılıyor." },
        { status: 409 }
      )
    }

    const hashedPassword = await bcrypt.hash(password, 12)

    const user = await prisma.user.create({
      data: { name, email, password: hashedPassword },
    })

    const { token } = await startSession(user, request)

    const response = NextResponse.json(
      { user: { id: user.id, name: user.name, email: user.email } },
      { status: 201 }
    )

    response.cookies.set(getAuthCookieOptions(token))
    return response
  } catch (error) {
    // Two requests for the same new address at the same time: the second one
    // hits the unique constraint.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Bu e-posta adresi zaten kullanılıyor." },
        { status: 409 }
      )
    }
    console.error("Register error:", error)
    return NextResponse.json(
      { error: "Kayıt sırasında bir hata oluştu." },
      { status: 500 }
    )
  }
}
