import { create } from "zustand"

interface AccountDialogStore {
  isOpen: boolean
  open: () => void
  close: () => void
}

/** Open state of the account settings dialog; it is opened from the user menu. */
export const useAccountDialog = create<AccountDialogStore>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}))
