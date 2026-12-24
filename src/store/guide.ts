import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { useShallow } from 'zustand/shallow'
import type { StoryFigures, StoryMoment } from '@/domain/story'

export type GuideStatus = 'off' | 'starting' | 'playing' | 'held' | 'stuck' | 'finished'
/** Why nothing moves. `step`: it waits for Next. `ready`: just reset. `looking`: an earlier step is on show. */
export type HoldReason = 'asked' | 'yours' | 'hidden' | 'reloaded' | 'step' | 'ready' | 'looking'

interface GuideRun {
  status: GuideStatus
  why: HoldReason | null
  /** The step it is on. */
  at: number
  /** How many steps are finished. */
  done: number
  /** Goes on by itself, or waits after each step. */
  auto: boolean
  /** The step it is hurrying to. */
  target: number | null
  /** A finished step on show again. */
  shown: number | null
  startedAt: number
  /** Seconds the current step has been playing. */
  spent: number
  /** What the guide could not find, in the words on screen. */
  missing: string | null
  similarId: string | null
  figures: Partial<Record<StoryMoment, StoryFigures>>
}

export const freshRun: GuideRun = { status: 'off', why: null, at: 0, done: 0, auto: true, target: null, shown: null, startedAt: 0, spent: 0, missing: null, similarId: null, figures: {} }

/**
 * The guided demo that is running in this tab. Changed only by app/guide/player. Screens read it through `useRun`:
 * `spent` changes many times a second, and drawing anything that often keeps React from ever finishing a heavy screen.
 */
export const useGuide = create<GuideRun>()(
  persist(() => freshRun, {
    name: 'citypulse.guide',
    storage: createJSONStorage(() => window.sessionStorage),
    // Nothing can be playing when a page opens, so whatever was running is held on the same step.
    merge: (saved, current) => {
      const run = { ...current, ...(saved as Partial<GuideRun>) }
      return run.status === 'off' || run.status === 'finished' ? run : { ...run, status: 'held', why: run.why === 'ready' ? 'ready' : 'reloaded', target: null, shown: null, spent: 0 }
    },
  }),
)

/** Everything about the run except the running clock. For that, see `onClock`. */
export const useRun = () => useGuide(useShallow(({ spent: _, ...run }) => run))
/** Calls back whenever the clock moves, without drawing anything. Returns a way to stop. */
export const onClock = (tell: (run: GuideRun) => void) => {
  tell(useGuide.getState())
  return useGuide.subscribe(tell)
}
