import type { Report, ReportStatus, Severity } from './types'

export const severityOrder: Severity[] = ['low', 'moderate', 'high', 'critical']

export const severityMeta: Record<Severity, { label: string; meaning: string }> = {
  low: { label: 'Low', meaning: 'An inconvenience. Safe to schedule.' },
  moderate: { label: 'Moderate', meaning: 'Disrupts daily life for a street or block.' },
  high: { label: 'High', meaning: 'Risk of injury or damage if left alone.' },
  critical: { label: 'Critical', meaning: 'Danger to life now. Dispatch at once.' },
}

/** `progress` drives the ring in StatusBadge: the ring fills as a report moves forward. */
export const statusMeta: Record<ReportStatus, { label: string; meaning: string; progress: number }> = {
  submitted: { label: 'Submitted', meaning: 'Received. Waiting for review.', progress: 0 },
  under_review: { label: 'Under review', meaning: 'Checked by AI, or by a moderator if unclear.', progress: 0.25 },
  assigned: { label: 'Assigned', meaning: 'A department has accepted it.', progress: 0.5 },
  in_progress: { label: 'In progress', meaning: 'A field officer is working on it.', progress: 0.75 },
  resolved: { label: 'Resolved', meaning: 'The department says it is fixed, with evidence.', progress: 1 },
  confirmed: { label: 'Confirmed', meaning: 'The citizen agrees it is fixed.', progress: 1 },
  rejected: { label: 'Not accepted', meaning: 'Not a civic issue, or not enough detail. Can be appealed.', progress: 0 },
}

export const statusOrder = Object.keys(statusMeta) as ReportStatus[]

/** The usual journey. `rejected` leaves it at any point. */
export const statusPath: ReportStatus[] = ['submitted', 'under_review', 'assigned', 'in_progress', 'resolved', 'confirmed']

export const nextStatus = (status: ReportStatus): ReportStatus | undefined => statusPath[statusPath.indexOf(status) + 1]
/** Steps still ahead. Empty once a report is confirmed or turned down. */
export const stepsAhead = (status: ReportStatus): ReportStatus[] => (status === 'rejected' ? [] : statusPath.slice(statusPath.indexOf(status) + 1))

/** How long a department has to fix each level, in hours. Administrators change them through `applyRules`. */
export const targetHours: Record<Severity, number> = { low: 168, moderate: 72, high: 24, critical: 4 }
export const hoursAsText = (hours: number) => (hours <= 24 || hours % 24 ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : `${hours / 24} days`)
export const targetText = (severity: Severity) => hoursAsText(targetHours[severity])

const HOUR = 3_600_000
export type TargetState = { kind: 'fixed'; took: number } | { kind: 'running' | 'late'; by: number }

/** Where a report stands against its target. `took` and `by` are in milliseconds. */
export function targetState(report: Pick<Report, 'severity' | 'status' | 'createdAt' | 'history'>, now: number, targets = targetHours): TargetState {
  const fixed = [...report.history].reverse().find((e) => e.status === 'resolved')
  if (fixed && (report.status === 'resolved' || report.status === 'confirmed')) return { kind: 'fixed', took: fixed.at - report.createdAt }
  const left = report.createdAt + targets[report.severity] * HOUR - now
  return left >= 0 ? { kind: 'running', by: left } : { kind: 'late', by: -left }
}

/* ---------- The person who reported it ---------- */

export type MyReportsFilter = 'all' | 'open' | 'waiting' | 'closed'

/** The department says it is done. Only the person who reported it can agree. */
export const awaitsAuthor = (report: Pick<Report, 'status'>) => report.status === 'resolved'
const finished = (report: Pick<Report, 'status'>) => report.status === 'confirmed' || report.status === 'rejected'

export function myReports(reports: Report[], authorId: string, filter: MyReportsFilter = 'all'): Report[] {
  const keep: Record<MyReportsFilter, (r: Report) => boolean> = {
    all: () => true,
    waiting: awaitsAuthor,
    closed: finished,
    open: (r) => !awaitsAuthor(r) && !finished(r),
  }
  return reports
    .filter((r) => r.authorId === authorId && keep[filter](r))
    .sort((a, b) => Number(awaitsAuthor(b)) - Number(awaitsAuthor(a)) || b.createdAt - a.createdAt)
}

export const disputeReasons = ['The problem is still there', 'It was fixed, then came back', 'Only part of it was fixed'] as const
