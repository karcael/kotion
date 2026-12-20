// Pure rules for server-side sessions. No database or framework imports, so
// they can be tested on their own.

export type SessionVerdict = "valid" | "revoked"

/**
 * Whether a correctly signed token still stands for a live session: it must
 * name a session record and that record must still exist. Tokens issued
 * before v1.7.0 name no record and are refused, so those browsers sign in
 * once more; keeping them valid would leave sessions that cannot be ended
 * one by one.
 */
export function sessionVerdict(input: {
  sessionId?: string
  recordExists: boolean
}): SessionVerdict {
  return input.sessionId && input.recordExists ? "valid" : "revoked"
}

const DEVICES: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Windows/, "Windows"],
  [/Linux|X11/, "Linux"],
]

// Order matters: Edge and Opera also say "Chrome", and Chrome says "Safari".
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
]

/** Short label for a session, such as "Mac, Chrome". */
export function describeUserAgent(userAgent: string | null | undefined): string {
  if (!userAgent) return "Bilinmeyen Cihaz"
  const device = DEVICES.find(([pattern]) => pattern.test(userAgent))?.[1]
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1]
  if (!device || !browser) return "Bilinmeyen Cihaz"
  return `${device}, ${browser}`
}
