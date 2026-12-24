import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface UiState {
  sidebarCollapsed: boolean
  mobileNavOpen: boolean
  searchOpen: boolean
  /** The list of keyboard shortcuts. */
  keysOpen: boolean
  /** What a guest tried to do, such as "confirm this report". Opens the sign-in prompt. */
  signInReason: string | null
  toggleSidebar: () => void
  setMobileNavOpen: (open: boolean) => void
  setSearchOpen: (open: boolean) => void
  setKeysOpen: (open: boolean) => void
  askToSignIn: (reason: string | null) => void
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      searchOpen: false,
      keysOpen: false,
      signInReason: null,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setSearchOpen: (searchOpen) => set({ searchOpen }),
      setKeysOpen: (keysOpen) => set({ keysOpen }),
      askToSignIn: (signInReason) => set({ signInReason }),
    }),
    { name: 'citypulse.ui', partialize: ({ sidebarCollapsed }) => ({ sidebarCollapsed }) },
  ),
)
