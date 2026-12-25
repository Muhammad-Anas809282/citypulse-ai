import { targetHours, type disputeReasons } from './report'
import type { DistrictId } from './city'
import type { WorkOrder } from './operations'
import type { CategoryId, DepartmentId, Report, Severity } from './types'

/** How well a department works, counted from finished and open jobs. No screen does its own sums. */

export type DisputeReason = (typeof disputeReasons)[number]

/** One job, stripped to what the figures need. A database view can return the same rows. */
export interface JobRecord {
  id: string
  departmentId: DepartmentId
  zoneId: string
  /** Where it was. Zones can be redrawn later, districts cannot. */
  districtId?: DistrictId
  officerId: string | null
  category: CategoryId
  severity: Severity
  receivedAt: number
  acceptedAt: number | null
  /** Null while the work is open, or after a citizen sent it back. */
  fixedAt: number | null
  answeredAt: number | null
  /** The citizen's last answer. Null while nobody has answered. */
  agreed: boolean | null
  reason?: DisputeReason
}

/** A live report as a record, so today's work counts beside last month's. */
export function recordOf(report: Report, order: WorkOrder | undefined, zoneId: string, reasons: readonly DisputeReason[], districtId?: DistrictId): JobRecord {
  const { history } = report
  const accepted = history.find((e) => e.status === 'assigned' && e.by !== 'citizen')
  const fixed = report.status === 'resolved' || report.status === 'confirmed' ? history.findLast((e) => e.status === 'resolved') : undefined
  const answer = history.findLast((e) => e.by === 'citizen' && (e.status === 'confirmed' || e.status === 'assigned'))
  const agreed = answer ? answer.status === 'confirmed' : null
  return {
    id: report.id, departmentId: report.departmentId, zoneId, districtId, officerId: order?.officerId ?? null, category: report.category, severity: report.severity,
    receivedAt: report.createdAt, acceptedAt: accepted?.at ?? null, fixedAt: fixed?.at ?? null, answeredAt: answer?.at ?? null, agreed,
    reason: agreed === false ? reasons.find((r) => answer!.note?.startsWith(r)) : undefined,
  }
}

/**
 * The past and the present as one list, each thing once. A server's past already holds the reports on
 * screen, and the ones on screen are newer.
 */
export function joined<T extends { id: string }>(past: T[], present: T[]): T[] {
  const here = new Set(present.map((r) => r.id))
  return [...past.filter((r) => !here.has(r.id)), ...present]
}

const HOUR = 3_600_000
export const DAY = 24 * HOUR
export const WEEK = 7 * DAY

export function median(numbers: number[]): number | null {
  if (!numbers.length) return null
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export interface Figures {
  received: number
  fixed: number
  /** Median hours from arriving to being accepted, and to being fixed. Null when there is nothing to measure. */
  acceptHours: number | null
  fixHours: number | null
  /** Share fixed inside the target, 0 to 1. */
  onTarget: number | null
  /** Share of citizens' answers that agreed the fix worked, 0 to 1. */
  agreed: number | null
  returned: number
}

export interface Span {
  from: number
  to: number
}
const within = (at: number | null, { from, to }: Span): at is number => at !== null && at > from && at <= to

/** Every figure counts what happened inside the span, so a slow job counts in the week it was finished. */
export function figuresOf(records: JobRecord[], span: Span, targets = targetHours): Figures {
  const fixed = records.filter((r) => within(r.fixedAt, span))
  const answered = records.filter((r) => within(r.answeredAt, span) && r.agreed !== null)
  const happy = answered.filter((r) => r.agreed).length
  return {
    received: records.filter((r) => within(r.receivedAt, span)).length,
    fixed: fixed.length,
    acceptHours: median(records.filter((r) => within(r.acceptedAt, span)).map((r) => (r.acceptedAt! - r.receivedAt) / HOUR)),
    fixHours: median(fixed.map((r) => (r.fixedAt! - r.receivedAt) / HOUR)),
    onTarget: fixed.length ? fixed.filter((r) => r.fixedAt! - r.receivedAt <= targets[r.severity] * HOUR).length / fixed.length : null,
    agreed: answered.length ? happy / answered.length : null,
    returned: answered.length - happy,
  }
}

export const spanOf = (now: number, days: number, back = 0): Span => ({ from: now - (back + 1) * days * DAY, to: now - back * days * DAY })

/** Equal steps of time, oldest first. */
export const steps = (records: JobRecord[], now: number, count: number, days: number) =>
  Array.from({ length: count }, (_, i) => {
    const span = spanOf(now, days, count - 1 - i)
    return { ...span, ...figuresOf(records, span) }
  })

/** The same figures for each zone, officer, problem or level. Keeps the order of `keys`. */
export const groupFigures = <K extends string>(records: JobRecord[], keys: K[], of: (r: JobRecord) => string | null, span: Span) =>
  keys.map((key) => ({ key, ...figuresOf(records.filter((r) => of(r) === key), span) }))

/** Why citizens sent work back, most common first. */
export function returnReasons(records: JobRecord[], span: Span, reasons: readonly DisputeReason[]) {
  const back = records.filter((r) => r.agreed === false && within(r.answeredAt, span))
  return reasons.map((reason) => ({ reason, count: back.filter((r) => r.reason === reason).length })).sort((a, b) => b.count - a.count)
}

/** "40 min", "6 h", "2.5 days". */
export function hoursText(hours: number | null): string {
  if (hours === null) return 'None yet'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours)} h`
  return `${Math.round((hours / 24) * 10) / 10} days`
}
export const shareText = (share: number | null) => (share === null ? 'None yet' : `${Math.round(share * 100)}%`)

/** Rows for a spreadsheet. Quotes are doubled, and a leading sign cannot turn a cell into a formula. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null) => {
    if (value === null) return ''
    if (typeof value === 'number') return String(Math.round(value * 100) / 100)
    const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}
