import { NextResponse } from "next/server"
import { clearedSessionCookieOptions } from "@/lib/session-token"

export async function POST() {
  const response = NextResponse.json({ success: true })
  response.cookies.set(clearedSessionCookieOptions())
  return response
}
