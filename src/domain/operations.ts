import { onClock } from './clock'
import { isHeld } from './community'
import { isLate } from './explorer'
import { distance, type LatLng } from './geo'
import { targetHours } from './report'
import type { CategoryId, DepartmentId, MediaAsset, Report, ReportStatus, StatusEvent } from './types'

/** How a department works: its people, its work orders, and what may happen to a report next. */

/* ---------- People ---------- */

/** Someone who signs in to run a department's desk. */
export interface Official {
  id: string
  /** Printed on a staff card, and used to sign in. */
  staffNo: string
  name: string
  title: string
  departmentId: DepartmentId
  /** Their home office. They may cover any zone of the department. */
  zoneId: string
}

/** Someone who goes out and does the work. */
export interface Officer {
  id: string
  name: string
  post: string
  departmentId: DepartmentId
  zoneId: string
  skills: CategoryId[]
  /** Jobs they can carry at once. */
  capacity: number
  onShift: boolean
  /** Last known place. */
  at: LatLng
}

/* ---------- Work orders ---------- */

/** One line of the job's log. Shared lines are also posted on the public report. */
export interface WorkNote {
  id: string
  at: number
  /** The name of whoever wrote it. */
  by: string
  body: string
  shared: boolean
}

/** The department's own record of one report. The report itself says how far the work has come. */
export interface WorkOrder {
  id: string
  reportId: string
  departmentId: DepartmentId
  officerId: string | null
  /** When the crew should arrive. */
  plannedFor: number | null
  instructions: string
  createdAt: number
  /** Finished checklist steps. */
  done: string[]
  log: WorkNote[]
  /** When the citizen was last asked for an answer. */
  remindedAt?: number
}

/** "KHI-2041" is the citizen's number and "WO-2041" the crew's, so nobody has to look one up from the other. */
export const orderIdFor = (reportId: string) => reportId.replace(/^[A-Z]+/, 'WO')

export const newOrder = (report: Pick<Report, 'id' | 'departmentId'>, now: number): WorkOrder => ({
  id: orderIdFor(report.id), reportId: report.id, departmentId: report.departmentId, officerId: null, plannedFor: null, instructions: '', createdAt: now, done: [], log: [],
})

/* ---------- Stages ---------- */

/** Where a report stands for the department. Finer than the public status, which stays the source of truth. */
export type Stage = 'new' | 'returned' | 'unassigned' | 'planned' | 'on_site' | 'waiting' | 'closed' | 'declined'

export function stageOf(report: Pick<Report, 'status' | 'history'>, order: Pick<WorkOrder, 'officerId'> | undefined): Stage {
  switch (report.status) {
    case 'submitted':
    case 'under_review': return 'new'
    // Only a citizen's answer can put a finished job back to "assigned".
    case 'assigned': return report.history.at(-1)?.by === 'citizen' ? 'returned' : order?.officerId ? 'planned' : 'unassigned'
    case 'in_progress': return 'on_site'
    case 'resolved': return 'waiting'
    case 'confirmed': return 'closed'
    case 'rejected': return 'declined'
  }
}

/** Stages that stand still until someone at the desk decides something. */
export const decisionStages: Stage[] = ['new', 'returned', 'unassigned']
export const needsDecision = (stage: Stage) => decisionStages.includes(stage)
/** The columns of the work board, in order. */
export const boardStages = ['unassigned', 'planned', 'on_site', 'waiting'] as const
export type BoardStage = (typeof boardStages)[number]
/** Work that came back joins the jobs that need an officer. */
export const boardStageOf = (stage: Stage): BoardStage | null => (stage === 'returned' ? 'unassigned' : (boardStages as readonly Stage[]).includes(stage) ? (stage as BoardStage) : null)

/** What a department may do to a report, by its status. "under_review" means handing it to another department. */
const moves: Record<ReportStatus, ReportStatus[]> = {
  submitted: ['under_review', 'assigned', 'rejected'],
  under_review: ['under_review', 'assigned', 'rejected'],
  assigned: ['under_review', 'assigned', 'in_progress'],
  in_progress: ['resolved'],
  resolved: [],
  confirmed: [],
  rejected: [],
}
export const mayMove = (from: ReportStatus, to: ReportStatus) => moves[from].includes(to)

/** Whether a department may take this step on this report. A report belongs to one department at a time, and a held one to none yet. */
export function mayHandle(report: Pick<Report, 'status' | 'departmentId' | 'triage'>, departmentId: DepartmentId, { status, passedTo }: Pick<StatusEvent, 'status' | 'passedTo'>): boolean {
  if (departmentId !== report.departmentId || isHeld(report) || !mayMove(report.status, status)) return false
  // Going back to "under review" only ever means another department looks at it.
  return (status === 'under_review') === Boolean(passedTo) && passedTo !== report.departmentId
}

/* ---------- Words people have to write ---------- */

export const passReasons = ['Another department owns this', 'Another department has to work here first'] as const
export const declineReasons = ['Not a problem the city can fix', 'Not enough detail to find it', 'Already reported', 'On private property'] as const

const NOTE_MIN = 10
export const NOTE_MAX = 300
/** The citizen reads this, so it has to say something. */
export function noteProblem(note: string): string | null {
  const text = note.trim()
  if (text.length < NOTE_MIN) return text ? 'Say a little more. The person who reported it will read this.' : 'Write a line for the person who reported it.'
  return text.length > NOTE_MAX ? `Shorten this to ${NOTE_MAX} characters.` : null
}

export const PROOF_MAX = 3
/** A repair is not a repair until someone else can see it. */
export const proofProblem = (media: MediaAsset[]): string | null =>
  !media.length ? 'Add a photo of the finished work.' : media.length > PROOF_MAX ? `Use up to ${PROOF_MAX} photos.` : null

/* ---------- Jobs ---------- */

/** Orders for one department count only while the report is still with it. */
export const orderFor = (report: Report, orders: Record<string, WorkOrder>) => {
  const order = orders[report.id]
  return order?.departmentId === report.departmentId ? order : undefined
}

const active: Stage[] = ['planned', 'on_site']
/** How many jobs an officer is carrying. Work that waits for a citizen's answer no longer counts. */
export const loadOf = (officerId: string, jobs: { stage: Stage; order?: WorkOrder }[]) => jobs.filter((j) => j.order?.officerId === officerId && active.includes(j.stage)).length

/* ---------- Choosing an officer ---------- */

export interface OfficerMatch {
  officer: Officer
  load: number
  metres: number
  skilled: boolean
  /** On shift, with room for one more job. */
  free: boolean
}

/** Officers for one job, best first: the right skill, then on shift, then room for more work, then distance. */
export function matchOfficers(report: Pick<Report, 'category' | 'position'>, officers: Officer[], loads: (officerId: string) => number): OfficerMatch[] {
  const score = (m: OfficerMatch) => (m.skilled ? 50 : 0) + (m.officer.onShift ? 30 : 0) + Math.max(0, 1 - m.load / m.officer.capacity) * 24 - Math.min(24, m.metres / 1000)
  return officers
    .map((officer): OfficerMatch => {
      const load = loads(officer.id)
      return { officer, load, metres: distance(officer.at, report.position), skilled: officer.skills.includes(report.category), free: officer.onShift && load < officer.capacity }
    })
    .sort((a, b) => score(b) - score(a) || a.officer.name.localeCompare(b.officer.name))
}

/* ---------- Planning a visit ---------- */

const HOUR = 3_600_000
export interface Slot {
  id: 'now' | 'soon' | 'evening' | 'tomorrow'
  at: number
}
/** Times worth offering. "This evening" disappears once it is evening. */
export function visitSlots(now: number, zone?: string): Slot[] {
  const atHour = (hour: number, days = 0) => onClock(now, { days, hour }, zone)
  const evening = atHour(18)
  return [
    { id: 'now', at: now },
    { id: 'soon', at: now + 2 * HOUR },
    ...(evening - now > 3 * HOUR ? [{ id: 'evening' as const, at: evening }] : []),
    { id: 'tomorrow', at: atHour(9, 1) },
  ]
}

/* ---------- When targets run out ---------- */

export const targetAt = (report: Pick<Report, 'createdAt' | 'severity'>, targets = targetHours) => report.createdAt + targets[report.severity] * HOUR

export const deadlineSteps = ['late', 'four-hours', 'day', 'three-days', 'later'] as const
export type DeadlineStep = (typeof deadlineSteps)[number]
export function deadlineStep(report: Report, now: number): DeadlineStep {
  const left = targetAt(report) - now
  return left < 0 ? 'late' : left <= 4 * HOUR ? 'four-hours' : left <= 24 * HOUR ? 'day' : left <= 72 * HOUR ? 'three-days' : 'later'
}

/* ---------- What the desk should hear about ---------- */

export type DeskAlertKind = 'new' | 'returned' | 'agreed' | 'late'
export interface DeskAlert {
  id: string
  kind: DeskAlertKind
  report: Report
  at: number
  /** The citizen's own words, or why another department passed it on. */
  note?: string
}

const letThrough = (e: StatusEvent) => e.by === 'moderator' && e.status === 'under_review'
const alertFor = (event: StatusEvent, report: Report): DeskAlertKind | null => {
  if (event.passedTo) return event.passedTo === report.departmentId ? 'new' : null
  // It reaches the desk only once a moderator has read it.
  if (letThrough(event)) return 'new'
  if (event.status === 'submitted') return 'new'
  if (event.by !== 'citizen') return null
  return event.status === 'confirmed' ? 'agreed' : event.status === 'assigned' ? 'returned' : null
}

/** Worked out from the reports themselves, so an alert can never disagree with the queue. */
export function deskAlerts(reports: Report[], now: number, days = 7): DeskAlert[] {
  const since = now - days * 24 * HOUR
  return reports
    .flatMap((report) => {
      // A report that was passed on is news when it arrives here, not when it was first sent.
      const passed = report.history.some((e) => e.passedTo === report.departmentId || letThrough(e))
      const events = report.history.flatMap((event): DeskAlert[] => {
        const kind = alertFor(event, report)
        return kind && !(passed && event.status === 'submitted') ? [{ id: `${report.id}-${event.id}`, kind, report, at: event.at, note: event.status === 'submitted' ? undefined : event.note }] : []
      })
      return isLate(report, now) ? [...events, { id: `${report.id}-late`, kind: 'late' as const, report, at: targetAt(report) }] : events
    })
    .filter((a) => a.at >= since && a.at <= now)
    .sort((a, b) => b.at - a.at)
}
