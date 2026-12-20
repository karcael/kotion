import { create } from "zustand"

interface SessionStore {
  /** User this tab was loaded for. Set once by the app layout. */
  userId: string | null
  /** True while the server no longer accepts the session. */
  sessionExpired: boolean
  setUserId: (userId: string) => void
  setSessionExpired: (expired: boolean) => void
}

export const useSession = create<SessionStore>()((set) => ({
  userId: null,
  sessionExpired: false,
  setUserId: (userId) => set({ userId }),
  setSessionExpired: (expired) => set({ sessionExpired: expired }),
}))
