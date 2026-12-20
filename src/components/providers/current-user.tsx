"use client"

import { createContext, useContext } from "react"

export interface CurrentUser {
  id: string
  name: string
  email: string
  image: string | null
}

const CurrentUserContext = createContext<CurrentUser | null>(null)

export function CurrentUserProvider({
  user,
  children,
}: {
  user: CurrentUser
  children: React.ReactNode
}) {
  return (
    <CurrentUserContext.Provider value={user}>
      {children}
    </CurrentUserContext.Provider>
  )
}

/** The signed-in user. Only available inside the authenticated app layout. */
export function useCurrentUser(): CurrentUser {
  const user = useContext(CurrentUserContext)
  if (!user) {
    throw new Error("useCurrentUser must be used inside CurrentUserProvider")
  }
  return user
}
