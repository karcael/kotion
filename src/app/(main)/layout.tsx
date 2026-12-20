import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth"
import { MainLayout as MainLayoutClient } from "@/components/main-layout"

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getSession()

  if (!user) {
    // The middleware only lets requests with a validly signed token reach this
    // layout, so a missing user means the cookie is stale. Clear it on the way
    // to the login page; a plain redirect to "/login" would loop.
    redirect("/api/auth/reset")
  }

  return <MainLayoutClient user={user}>{children}</MainLayoutClient>
}
