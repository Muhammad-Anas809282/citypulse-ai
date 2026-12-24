import type { Deps } from '../core/deps'
import { commuteAlerts } from './jobs/commutes'
import { failed, runJob } from './jobs/lease'
import { dailyScore } from './jobs/score'
import { checkAudit, keepSeal } from './jobs/seal'
import { forgetJourneys, remindAboutRepairs, sweepUploads, takeDownNotices } from './jobs/tidy'

/** B9. Work that nobody asks for: commute checks, daily scores, clean-up. */
export interface Job { name: string; every: number; work: (deps: Deps) => Promise<unknown> }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
export const jobs: Job[] = [
  { name: 'commutes', every: MINUTE, work: commuteAlerts },
  // Looked at often so it happens soon after midnight in Karachi. It writes once a day.
  { name: 'score', every: 10 * MINUTE, work: dailyScore },
  { name: 'uploads', every: HOUR, work: sweepUploads },
  { name: 'journeys', every: HOUR, work: forgetJourneys },
  { name: 'notices', every: HOUR, work: takeDownNotices },
  { name: 'reminders', every: HOUR, work: remindAboutRepairs },
  { name: 'audit', every: 6 * HOUR, work: checkAudit },
  { name: 'seal', every: 24 * HOUR, work: keepSeal },
]

/**
 * Starts every job on a timer of its own, so a slow or failing one does not hold up the others. The next
 * look is set only when the last has finished, so none overlaps itself. Returns a way to stop them all.
 */
export function startJobs(deps: Deps, list: Job[] = jobs, { first = 5000, look = MINUTE } = {}): () => void {
  const timers = new Map<string, NodeJS.Timeout>()
  let stopped = false
  const wait = (job: Job, time: number) => timers.set(job.name, setTimeout(async () => {
    try {
      await runJob(deps, job.name, job.every, job.work)
    } catch (error) {
      // A run that was cut off by stopping is not a fault.
      if (!stopped) failed(deps, job.name, error)
    }
    if (!stopped) wait(job, Math.min(job.every, look))
  }, time))
  for (const job of list) wait(job, first)
  return () => {
    stopped = true
    for (const timer of timers.values()) clearTimeout(timer)
  }
}
