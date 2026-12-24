import { isOpen } from './community'
import { bySeriousness } from './explorer'
import { DAY, figuresOf, steps, type Figures, type JobRecord } from './performance'
import type { Report, StatusEvent } from './types'

/** What the public site says about the city. Every figure is counted, never typed in. */

export interface CityToday {
  open: number
  /** Open reports a department has accepted. */
  working: number
  /** Over the past four weeks. */
  month: Figures
}

export function cityToday(reports: Report[], history: JobRecord[], now: number): CityToday {
  const open = reports.filter(isOpen)
  return {
    open: open.length,
    working: open.filter((r) => r.status !== 'submitted' && r.status !== 'under_review').length,
    month: figuresOf(history, { from: now - 28 * DAY, to: now }),
  }
}

/** One step in the life of a report. */
export interface Moment {
  report: Report
  event: StatusEvent
}

/** The latest steps across the city, newest first. One per report, so a busy one does not fill the list. */
export function latestMoments(reports: Report[], limit: number): Moment[] {
  return reports
    .flatMap((report) => {
      const event = report.history.at(-1)
      // A refusal is between the department and the person who asked.
      return event && event.status !== 'rejected' ? [{ report, event }] : []
    })
    .sort((a, b) => b.event.at - a.event.at)
    .slice(0, limit)
}

/** The open reports that lead the pulse on the front page: the most serious first, one for each area. */
export function pulseSources(reports: Report[], limit: number): Report[] {
  const seen = new Set<string>()
  return reports
    .filter(isOpen)
    .sort((a, b) => bySeriousness(a, b))
    .filter((r) => !seen.has(r.area) && seen.add(r.area))
    .slice(0, limit)
}

export interface Change {
  first: Figures
  last: Figures
  /** Every week in between, oldest first. */
  weeks: ReturnType<typeof steps>
}

/** The first four weeks on record beside the last four. */
export function changeOver(history: JobRecord[], now: number, weeks = 12): Change {
  const month = 28 * DAY
  const start = now - weeks * 7 * DAY
  return { first: figuresOf(history, { from: start, to: start + month }), last: figuresOf(history, { from: now - month, to: now }), weeks: steps(history, now, weeks, 7) }
}
