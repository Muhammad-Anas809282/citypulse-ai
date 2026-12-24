import type { Deps } from '../core/deps'

/** B9. Work that nobody asks for: commute checks, daily scores, clean-up. Returns a way to stop it. */
export const startJobs = (_deps: Deps): (() => void) => () => undefined
