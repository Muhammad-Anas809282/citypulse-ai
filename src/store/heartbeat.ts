import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface HeartbeatState {
  /** The logo stands still, because somebody asked for it. */
  still: boolean
  setStill: (still: boolean) => void
}

/** Movement that never ends needs a way to stop it. One choice, for every screen, remembered on this device. */
export const useHeartbeat = create<HeartbeatState>()(
  persist((set) => ({ still: false, setStill: (still) => set({ still }) }), { name: 'citypulse.heartbeat', partialize: ({ still }) => ({ still }) }),
)

/** One loop, as in heartbeat.css, and how much of it moves. All in milliseconds. */
export const loop = 4000
export const moving = 1450

/**
 * Gives every logo its beat, by an attribute on <html> that the styles listen to. No logo is ever drawn again for it.
 * Between two beats no animation exists, so a screen that nobody touches costs nothing. A hidden tab has no heartbeat.
 */
export function startHeartbeat() {
  const root = document.documentElement
  const less = window.matchMedia('(prefers-reduced-motion: reduce)')
  const beat = () => {
    if (document.hidden || less.matches || useHeartbeat.getState().still || root.hasAttribute('data-paused')) return
    root.dataset.beat = ''
    setTimeout(() => { delete root.dataset.beat }, moving)
  }
  const apply = (still: boolean) => {
    if (still) root.dataset.heartbeat = 'still'
    else delete root.dataset.heartbeat
  }
  apply(useHeartbeat.getState().still)
  useHeartbeat.subscribe((s) => {
    apply(s.still)
    // Whoever starts it again sees at once that it worked.
    if (!s.still) beat()
  })
  setInterval(beat, loop)
}
