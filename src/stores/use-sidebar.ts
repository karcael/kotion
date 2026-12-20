import { create } from "zustand"
import { persist } from "zustand/middleware"

interface SidebarStore {
  /** Desktop: whether the sidebar is shown next to the page. */
  isOpen: boolean
  /** Phone: whether the drawer is open over the page. Always starts closed. */
  mobileOpen: boolean
  isResizing: boolean
  width: number
  refreshKey: number
  titleOverrides: Record<string, string>
  /** Pages whose sub-pages are shown in the tree; remembered across visits. */
  expanded: Record<string, boolean>
  open: () => void
  close: () => void
  toggle: () => void
  openMobile: () => void
  closeMobile: () => void
  setIsResizing: (isResizing: boolean) => void
  setWidth: (width: number) => void
  refresh: () => void
  setTitleOverride: (id: string, title: string) => void
  clearTitleOverride: (id: string) => void
  setExpanded: (id: string, value: boolean) => void
  expandMany: (ids: string[]) => void
}

export const useSidebar = create<SidebarStore>()(
  persist(
    (set) => ({
      isOpen: true,
      mobileOpen: false,
      isResizing: false,
      width: 240,
      refreshKey: 0,
      titleOverrides: {},
      expanded: {},
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
      toggle: () => set((state) => ({ isOpen: !state.isOpen })),
      openMobile: () => set({ mobileOpen: true }),
      closeMobile: () =>
        set((state) => (state.mobileOpen ? { mobileOpen: false } : state)),
      setIsResizing: (isResizing) => set({ isResizing }),
      setWidth: (width) => set({ width }),
      refresh: () => set((state) => ({ refreshKey: state.refreshKey + 1 })),
      setTitleOverride: (id, title) =>
        set((state) => ({
          titleOverrides: { ...state.titleOverrides, [id]: title },
        })),
      clearTitleOverride: (id) =>
        set((state) => {
          const next = { ...state.titleOverrides }
          delete next[id]
          return { titleOverrides: next }
        }),
      setExpanded: (id, value) =>
        set((state) => {
          const next = { ...state.expanded }
          if (value) next[id] = true
          else delete next[id]
          return { expanded: next }
        }),
      expandMany: (ids) =>
        set((state) => {
          const missing = ids.filter((id) => !state.expanded[id])
          if (missing.length === 0) return state
          const next = { ...state.expanded }
          for (const id of missing) next[id] = true
          return { expanded: next }
        }),
    }),
    {
      name: "kotion-sidebar",
      partialize: (state) => ({ width: state.width, expanded: state.expanded }),
    },
  ),
)
