import { hoursAsText, severityMeta, severityOrder, targetHours, targetState } from './report'
import type { Report, Severity } from './types'

/**
 * The priority score, 0 to 100. A model reads each report for danger and looks at what is coming.
 * These rules turn that, and the plain facts, into points, so a person can always see why one report
 * sits above another. Administrators change the points through `applyRules`.
 */

export type FactorId = 'severity' | 'people' | 'waiting' | 'danger' | 'outlook' | 'returned'

/** The most each reason can add. Together they make 100. */
export const priorityPoints: Record<FactorId, number> = { severity: 36, people: 16, waiting: 18, danger: 14, outlook: 8, returned: 8 }

/** What a model says about one report. */
export interface RiskReading {
  /** 0 to 1. */
  danger: number
  /** Short reasons, strongest first. */
  dangerReasons: string[]
  /** Whether things around it are getting worse, 0 to 1. A forecast. */
  outlook: number
  outlookReason: string | null
}

/** Used until a model has read a report. Everything that can be counted still counts. */
export const noReading: RiskReading = { danger: 0, dangerReasons: [], outlook: 0, outlookReason: null }

export interface Factor {
  id: FactorId
  points: number
  most: number
  why: string
  /** Read or forecast by the model, not counted. */
  read?: boolean
}

export type PriorityBand = 'now' | 'today' | 'week' | 'free'
export interface Priority {
  score: number
  band: PriorityBand
  /** Reasons that added something, biggest first. */
  factors: Factor[]
}

const HOUR = 3_600_000
/** This many confirmations earn every point for people. */
const CROWD = 120
const share: Record<Severity, number> = { low: 0.14, moderate: 0.4, high: 0.72, critical: 1 }
const between = (n: number) => Math.min(1, Math.max(0, n))

/** What the score means for the day's work. A fresh report has few points yet, so danger sets the least it may say. */
export function bandOf(score: number, severity: Severity): PriorityBand {
  if (severity === 'critical' || score >= 62) return 'now'
  if (severity === 'high' || score >= 45) return 'today'
  return score >= 28 ? 'week' : 'free'
}

/** `rules` lets an administrator try other points and targets before anyone else sees them. */
export function priorityOf(report: Report, risk: RiskReading, now: number, rules = { points: priorityPoints, targets: targetHours }): Priority {
  const target = targetState(report, now, rules.targets)
  const targetText = hoursAsText(rules.targets[report.severity])
  const hours = (ms: number) => (ms >= 48 * HOUR ? `${Math.round(ms / (24 * HOUR))} days` : `${Math.max(1, Math.round(ms / HOUR))} ${Math.round(ms / HOUR) <= 1 ? 'hour' : 'hours'}`)
  // Two thirds of the points for using up the target, the rest for going past it.
  const used = target.kind === 'fixed' ? 0 : target.kind === 'late' ? 2 / 3 + between(target.by / (72 * HOUR)) / 3 : between((now - report.createdAt) / (now - report.createdAt + target.by)) * (2 / 3)
  const returned = report.history.at(-1)?.by === 'citizen' && report.status === 'assigned'
  const all: (Omit<Factor, 'points' | 'most'> & { part: number })[] = [
    { id: 'severity', part: share[report.severity], why: `${severityMeta[report.severity].label}: ${severityMeta[report.severity].meaning.replace(/^./, (c) => c.toLowerCase()).replace(/\.$/, '')}` },
    { id: 'people', part: between(Math.log(1 + report.confirmCount) / Math.log(1 + CROWD)), why: `${report.confirmCount} ${report.confirmCount === 1 ? 'person has' : 'people have'} confirmed it` },
    { id: 'waiting', part: used, why: target.kind === 'late' ? `${hours(target.by)} past the ${targetText} target` : target.kind === 'running' ? `${hours(target.by)} left of the ${targetText} target` : 'Already fixed' },
    { id: 'danger', part: between(risk.danger), why: risk.dangerReasons.slice(0, 2).join('. '), read: true },
    { id: 'outlook', part: between(risk.outlook), why: risk.outlookReason ?? '', read: true },
    { id: 'returned', part: returned ? 1 : 0, why: 'The citizen says the last repair did not work' },
  ]
  const factors = all
    .map(({ part, ...f }): Factor => ({ ...f, points: Math.round(part * rules.points[f.id]), most: rules.points[f.id] }))
    .filter((f) => f.points > 0)
    .sort((a, b) => b.points - a.points)
  const score = Math.min(100, factors.reduce((n, f) => n + f.points, 0))
  return { score, band: bandOf(score, report.severity), factors }
}

/** Most urgent first. Equal scores go to the worse problem, then the one that has waited longest. */
export const byPriority = <T extends { report: Report; priority: Priority }>(a: T, b: T) =>
  b.priority.score - a.priority.score || severityOrder.indexOf(b.report.severity) - severityOrder.indexOf(a.report.severity) || a.report.createdAt - b.report.createdAt
