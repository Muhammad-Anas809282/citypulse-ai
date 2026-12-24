import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const media = () => window.matchMedia('(prefers-color-scheme: dark)')
const resolve = (preference: ThemePreference): ResolvedTheme =>
  preference === 'system' ? (media().matches ? 'dark' : 'light') : preference

interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      preference: 'system',
      resolved: resolve('system'),
      setPreference: (preference) => set({ preference, resolved: resolve(preference) }),
    }),
    {
      name: 'citypulse.theme',
      partialize: ({ preference }) => ({ preference }),
      merge: (saved, current) => {
        const preference = (saved as Partial<ThemeState> | undefined)?.preference ?? current.preference
        return { ...current, preference, resolved: resolve(preference) }
      },
    },
  ),
)

/** Keeps <html data-theme> in step with the store and with the operating system. */
export function startThemeSync() {
  const apply = (theme: ResolvedTheme) => {
    document.documentElement.dataset.theme = theme
  }
  apply(useTheme.getState().resolved)
  useTheme.subscribe((state) => apply(state.resolved))
  media().addEventListener('change', () => {
    const { preference, setPreference } = useTheme.getState()
    if (preference === 'system') setPreference('system')
  })
}
