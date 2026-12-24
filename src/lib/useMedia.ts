import { useSyncExternalStore } from 'react'

/** The widths where layouts change. The same numbers as Tailwind's `sm`, `md` and `lg`. */
export const widths = { card: '(max-width: 39.99rem)', phone: '(max-width: 47.99rem)', desktop: '(min-width: 64rem)' } as const

/** True while a media query matches. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', changed)
      return () => media.removeEventListener('change', changed)
    },
    () => window.matchMedia(query).matches,
  )
}
