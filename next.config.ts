import type { NextConfig } from "next"
import packageJson from "./package.json"

// Origins the editor's embed block may frame (Video ve Gömme). Must equal
// EMBED_FRAME_ORIGINS in src/lib/embed-providers.ts; a test checks it. The
// app frames nothing of its own: the PDF export prints from an about:blank
// frame, which frame-src does not govern.
const EMBED_FRAME_ORIGINS = [
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
  "https://www.google.com",
  "https://www.openstreetmap.org",
]

// Sent with every response. A full Content-Security-Policy needs nonces for
// the framework's inline scripts and is left for a later change; framing of
// the app is forbidden and the app may only frame the embed providers.
const contentSecurityPolicy = [
  "frame-ancestors 'none'",
  `frame-src ${EMBED_FRAME_ORIGINS.join(" ")}`,
].join("; ")

// Permissions-Policy: fullscreen, picture-in-picture and encrypted-media are
// not listed, so the top page keeps their defaults ("self", and "*" for
// picture-in-picture) and the embed frame's `allow` attribute can delegate
// them. Camera, microphone, geolocation and payment stay off for frames too.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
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

// Herkese Açık Bağlantı pages and their API (see headers() below).
const publicLinkHeaders = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Cache-Control", value: "no-store" },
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
    return [
      { source: "/:path*", headers: securityHeaders },
      // Public links. Listed after the general rule on purpose: for the same
      // key the later entry wins, so the stricter Referrer-Policy replaces
      // the general one. The token is part of these addresses and must not
      // reach other sites; nothing here may be cached or indexed. The public
      // routes set the same headers themselves (src/lib/public-response.ts).
      { source: "/p/:path*", headers: publicLinkHeaders },
      { source: "/api/public/:path*", headers: publicLinkHeaders },
    ]
  },
}

export default config
