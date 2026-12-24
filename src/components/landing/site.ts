import { createContext, useContext } from 'react'

export interface Site {
  /** Moves to a section. The address keeps its name, so it can be shared. */
  goTo: (id: string) => void
  /** Nothing should move by itself: the person paused it, or their device asks for less motion. */
  still: boolean
  paused: boolean
  setPaused: (paused: boolean) => void
}

/** Kept apart from the page frame, so editing the frame never leaves two of these alive. */
export const SiteContext = createContext<Site | null>(null)

export function useSite(): Site {
  const site = useContext(SiteContext)
  if (!site) throw new Error('Public pages belong inside <SitePage>')
  return site
}
