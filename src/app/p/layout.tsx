import type { Metadata } from "next"
import "../styles/public.css"

// Public pages are for the people who were given the link, not for search
// engines; the token must not travel on as a referrer.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
}

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return children
}
