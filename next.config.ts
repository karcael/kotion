import type { NextConfig } from "next"
import packageJson from "./package.json"

// Sent with every response. A full Content-Security-Policy needs nonces for
// the framework's inline scripts and is left for a later change; framing is
// already forbidden here.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
]

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "prisma", "@prisma/adapter-pg", "pg"],
  // No next/image usage in the app, so the optimizer endpoint stays closed.
  images: { unoptimized: true },
  env: {
    // Single source of truth for the version shown in the interface.
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

export default config
