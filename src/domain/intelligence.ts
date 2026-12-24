import type { DistrictId } from './city'
import { isHeld, isOpen } from './community'
import { distance, middleOf, type LatLng } from './geo'
import { severityOrder } from './report'
import type { CategoryId, DepartmentId, ModerationVerdict, Report, Severity } from './types'

/** How often people agree with the AI, and what the reports say when they are read together. */

/* ---------- The AI against people ---------- */

/** One report the AI read, and what people made of it in the end. */
export interface ModelRun {
  id: string
  at: number
  /** Null when the AI could not tell. */
  category: CategoryId | null
  confidence: number
  severity: Severity
  departmentId: DepartmentId
  verdict: ModerationVerdict
  final: { category: CategoryId; severity: Severity; departmentId: DepartmentId }
  /** A person decided it was not a city problem. */
  refused: boolean
}

export function runOf(report: Report): ModelRun | null {
  const { triage } = report
  return triage ? {
    id: report.id, at: report.createdAt, category: triage.category, confidence: triage.confidence, severity: triage.severity, departmentId: triage.departmentId, verdict: triage.verdict,
    final: { category: report.category, severity: report.severity, departmentId: report.departmentId },
    refused: report.status === 'rejected' && report.history.at(-1)?.by === 'moderator',
  } : null
}

export type ModelPart = 'category' | 'severity' | 'department'
export const modelParts: ModelPart[] = ['category', 'severity', 'department']
const agrees = (r: ModelRun, part: ModelPart) => (part === 'department' ? r.departmentId === r.final.departmentId : r[part] === r.final[part])
/** Reports that were refused say nothing about whether the category was right. */
const judged = (runs: ModelRun[], part: ModelPart) => runs.filter((r) => !r.refused && (part !== 'category' || r.category !== null))

/** Share of reports where people kept the AI's answer, 0 to 1. Null when it has read nothing. */
export function agreement(runs: ModelRun[], part: ModelPart): number | null {
  const list = judged(runs, part)
  return list.length ? list.filter((r) => agrees(r, part)).length / list.length : null
}

const DAY = 86_400_000
export const agreementByWeek = (runs: ModelRun[], now: number, weeks: number) =>
  Array.from({ length: weeks }, (_, i) => {
    const to = now - (weeks - 1 - i) * 7 * DAY
    const own = runs.filter((r) => r.at > to - 7 * DAY && r.at <= to)
    return { to, count: own.length, category: agreement(own, 'category'), severity: agreement(own, 'severity'), department: agreement(own, 'department') }
  })

export interface Bucket {
  from: number
  to: number
  count: number
  /** How sure it said it was, on average. */
  said: number
  /** How often it was right. */
  right: number
}

const edges = [0.4, 0.6, 0.7, 0.8, 0.9, 1.0001]
/** When it says 80%, is it right 80% of the time? Buckets with too few reports to judge are left out. */
export function calibration(runs: ModelRun[], least = 8): Bucket[] {
  const list = judged(runs, 'category')
  return edges.slice(1).flatMap((to, i) => {
    const from = edges[i]!
    const own = list.filter((r) => r.confidence >= from && r.confidence < to)
    return own.length < least ? [] : [{ from, to: Math.min(1, to), count: own.length, said: own.reduce((n, r) => n + r.confidence, 0) / own.length, right: own.filter((r) => agrees(r, 'category')).length / own.length }]
  })
}

/** Average distance between what it claims and what is true, weighted by how often it happens. */
export const calibrationGap = (buckets: Bucket[]) => {
  const total = buckets.reduce((n, b) => n + b.count, 0)
  return total ? buckets.reduce((n, b) => n + Math.abs(b.said - b.right) * b.count, 0) / total : null
}

export interface MixUp {
  said: CategoryId
  meant: CategoryId
  count: number
}
export function mixUps(runs: ModelRun[], limit = 5): MixUp[] {
  const pairs = new Map<string, MixUp>()
  for (const r of judged(runs, 'category')) {
    if (agrees(r, 'category')) continue
    const key = `${r.category}>${r.final.category}`
    pairs.set(key, { said: r.category!, meant: r.final.category, count: (pairs.get(key)?.count ?? 0) + 1 })
  }
  return [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, limit)
}

/** How useful it is to ask a person: held reports that really were not city problems, and ones that slipped through. */
export function holdQuality(runs: ModelRun[]) {
  const held = runs.filter((r) => r.verdict === 'review')
  const passed = runs.filter((r) => r.verdict === 'clear')
  return { held: held.length, refused: held.filter((r) => r.refused).length, passed: passed.length, missed: passed.filter((r) => r.refused).length }
}

/** How many reports a person would have to read at another threshold, and how many wrong answers that would catch. */
export function atThreshold(runs: ModelRun[], sure: number) {
  const list = judged(runs, 'category')
  const asked = list.filter((r) => r.confidence < sure)
  const wrong = list.filter((r) => !agrees(r, 'category'))
  return { asked: list.length ? asked.length / list.length : 0, caught: wrong.length ? wrong.filter((r) => r.confidence < sure).length / wrong.length : 0 }
}

/* ---------- Emerging clusters ---------- */

export interface ReportCluster {
  id: string
  at: LatLng
  reports: Report[]
  /** The most common problem in it. */
  category: CategoryId
  /** All of one kind, or several kinds in one place. */
  mixed: boolean
  level: Severity
  /** Reports that arrived in the past day. */
  fresh: number
  people: number
}

/** Open reports that lie close together, linked neighbour to neighbour. Worst and busiest first. */
export function findClusters(reports: Report[], now: number, { reach = 1500, least = 3 } = {}): ReportCluster[] {
  const left = new Set(reports.filter((r) => isOpen(r) && !isHeld(r)))
  const found: ReportCluster[] = []
  for (const start of left) {
    const group = [start]
    left.delete(start)
    for (const r of group) for (const other of left) if (distance(r.position, other.position) <= reach) {
      group.push(other)
      left.delete(other)
    }
    if (group.length < least) continue
    const kinds = new Map<CategoryId, number>()
    for (const r of group) kinds.set(r.category, (kinds.get(r.category) ?? 0) + 1)
    const [category] = [...kinds].sort((a, b) => b[1] - a[1])[0]!
    found.push({
      id: group.map((r) => r.id).sort().join('+'), at: middleOf(group.map((r) => r.position)), reports: group, category, mixed: kinds.size > 1,
      level: group.reduce<Severity>((worst, r) => (severityOrder.indexOf(r.severity) > severityOrder.indexOf(worst) ? r.severity : worst), 'low'),
      fresh: group.filter((r) => now - r.createdAt <= DAY).length, people: group.reduce((n, r) => n + r.confirmCount, 0),
    })
  }
  return found.sort((a, b) => severityOrder.indexOf(b.level) - severityOrder.indexOf(a.level) || b.people - a.people)
}

/* ---------- Risk by district ---------- */

/** A forecast for the next day. Always AI output. */
export interface DistrictRisk {
  districtId: DistrictId
  /** 0 to 100. */
  score: number
  level: Severity
  /** Why, strongest first. */
  drivers: string[]
}
export const riskLevel = (score: number): Severity => (score >= 70 ? 'critical' : score >= 45 ? 'high' : score >= 22 ? 'moderate' : 'low')
