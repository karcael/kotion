// Small input checks shared by the route handlers.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: unknown): value is string {
  return (
    typeof value === "string" && value.length <= 254 && EMAIL_PATTERN.test(value)
  )
}

/** Returns the trimmed name, or null if it is not a usable name. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const name = value.trim()
  return name.length >= 1 && name.length <= 100 ? name : null
}

export const PASSWORD_MIN_LENGTH = 8

export function isValidPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= PASSWORD_MIN_LENGTH &&
    value.length <= 200 &&
    value.trim().length > 0
  )
}

/** Parses a JSON request body into a plain object, or returns null. */
export async function readJsonObject(
  request: Request
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) return null
    return body as Record<string, unknown>
  } catch {
    return null
  }
}
