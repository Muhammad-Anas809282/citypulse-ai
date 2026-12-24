import { districtAt, type CitySignal, type District } from './city'
import type { TripPlan } from './commute'
import { isHeld, isOpen } from './community'
import type { LatLng } from './geo'
import type { WorkOrder } from './operations'
import { cityPulse } from './pulse'
import { evidenceReady, locationReady, type ReportDraft, type Triage } from './reporting'
import type { AppNotification, DepartmentId, Report, Role } from './types'

/** The guided demo: one report, from the street to the repair, in fifteen steps. Rules only. The words are in config/story. */

export const storyOrder = ['discover', 'evidence', 'moderate', 'classify', 'duplicates', 'assign', 'feed', 'map', 'commute', 'receive', 'officer', 'proof', 'notify', 'confirm', 'figures'] as const
export type StoryStepId = (typeof storyOrder)[number]

export interface StoryStep {
  id: StoryStepId
  /** Whose eyes we are looking through. */
  part: Role
  title: string
  says: string
  /** The shortest time it stays on screen when the story plays by itself. */
  seconds: number
}

/** The city's numbers at one moment. */
export interface StoryFigures {
  /** City Pulse Score. */
  score: number
  /** The score of the district the report is in. */
  district: number
  open: number
  /** Repairs that the people who reported them agreed to, in the past week. */
  agreed: number
}
export type StoryMoment = 'before' | 'open' | 'after'

/** Everything the results are judged by. Collected from the stores, so these rules never read one themselves. */
export interface StoryFacts {
  citizenId: string | null
  /** The department of the official at the desk. */
  desk: DepartmentId | null
  draft: ReportDraft
  /** What the AI said about the draft. Gone once the report is sent. */
  triage: Triage | null
  /** The report the story made. */
  report: Report | null
  order: WorkOrder | null
  /** The citizen's own. */
  notifications: AppNotification[]
  plan: TripPlan | null
  /** The report the AI found beside this one. */
  similarId: string | null
  figures: Partial<Record<StoryMoment, StoryFigures>>
}

const repaired = (r: Report | null) => r?.history.findLast((e) => e.status === 'resolved')

const results: Record<StoryStepId, (f: StoryFacts) => boolean> = {
  discover: (f) => f.citizenId !== null || f.report !== null,
  evidence: (f) => f.report !== null || (f.draft.media.length > 0 && evidenceReady(f.draft) && locationReady(f.draft)),
  moderate: (f) => (f.report?.triage?.verdict ?? f.triage?.moderation.verdict) === 'clear',
  classify: (f) => Boolean(f.report?.triage?.category ?? f.triage?.category),
  duplicates: (f) => f.similarId !== null || Boolean(f.triage?.duplicates.some((d) => d.likely)),
  assign: (f) => Boolean(f.report?.departmentId),
  feed: (f) => f.report !== null && !isHeld(f.report),
  map: (f) => f.report !== null && !isHeld(f.report) && f.report.position.length === 2,
  commute: (f) => Boolean(f.report && f.plan?.routes.some((r) => r.hazards.some((h) => h.reportId === f.report!.id))),
  receive: (f) => f.report !== null && f.report.status !== 'submitted' && f.desk === f.report.departmentId,
  officer: (f) => Boolean(f.order?.officerId) && f.report?.status !== 'submitted' && f.report?.status !== 'under_review',
  proof: (f) => Boolean(repaired(f.report)?.media?.length),
  notify: (f) => { const fixed = repaired(f.report); return Boolean(fixed && f.notifications.some((n) => n.reportId === f.report!.id && n.kind === 'status' && n.createdAt >= fixed.at)) },
  confirm: (f) => f.report?.status === 'confirmed',
  figures: (f) => f.report?.status === 'confirmed' && f.figures.after !== undefined,
}

/** Whether a step has really happened, whoever did it. */
export const isDone = (id: StoryStepId, facts: StoryFacts): boolean => results[id](facts)

const WEEK = 7 * 86_400_000

/** Counts the city by the platform's own rules. */
export function storyFigures(all: Report[], signals: CitySignal[], districts: District[], at: LatLng, now: number): StoryFigures {
  const reports = all.filter((r) => !isHeld(r))
  const pulse = cityPulse(reports, signals, districts, now)
  const district = districtAt(at, districts)
  return {
    score: pulse.score,
    district: district ? pulse.districts[district.id].score : pulse.score,
    open: reports.filter(isOpen).length,
    agreed: reports.filter((r) => r.status === 'confirmed' && now - (r.history.at(-1)?.at ?? r.createdAt) <= WEEK).length,
  }
}

/** Seconds of the story still to come. `spent` is how long the current step has been on. */
export function secondsLeft(steps: Pick<StoryStep, 'seconds'>[], at: number, spent = 0): number {
  const now = Math.max(0, (steps[at]?.seconds ?? 0) - spent)
  return Math.round(now + steps.slice(at + 1).reduce((n, s) => n + s.seconds, 0))
}

/** 95 becomes "1:35". */
export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`
