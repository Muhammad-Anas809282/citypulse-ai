import { activeSignals, districtAt, levelOf, type CitySignal, type District, type DistrictId } from './city'
import { isOpen } from './community'
import { isLate } from './explorer'
import type { LatLng } from './geo'
import type { Report, Severity } from './types'

/**
 * The City Pulse Score. Every district starts at 100. Open problems, late repairs and bad conditions
 * take points away, and repairs that residents confirm give some back. The city's score is the average
 * of its districts. It is arithmetic, not AI, so anyone can check it.
 */

export type PulsePartId = 'problems' | 'late' | 'conditions' | 'repairs'

export interface PulsePart {
  id: PulsePartId
  /** Negative when it pulls the score down. */
  points: number
  count: number
}

export interface Pulse {
  score: number
  parts: PulsePart[]
}

const problemPoints: Record<Severity, number> = { low: 1, moderate: 2, high: 6, critical: 12 }
const conditionPoints: Record<Severity, number> = { low: 0, moderate: 2, high: 5, critical: 8 }
const LATE_POINTS = 3
const REPAIR_POINTS = 2
/** No single cause may empty the score. */
const limits: Record<PulsePartId, number> = { problems: 45, late: 20, conditions: 35, repairs: 10 }
const WEEK = 7 * 86_400_000

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

/** The score for one place, given only what is happening there. */
export function pulseOf(reports: Report[], signals: CitySignal[], now: number, targets?: Record<Severity, number>): Pulse {
  const open = reports.filter(isOpen)
  const late = open.filter((r) => isLate(r, now, targets))
  const rough = signals.filter((s) => conditionPoints[levelOf(s)] > 0)
  const repaired = reports.filter((r) => r.status === 'confirmed' && now - (r.history.at(-1)?.at ?? r.createdAt) <= WEEK)
  const part = (id: PulsePartId, points: number, count: number, sign: 1 | -1): PulsePart => ({ id, count, points: sign * Math.min(limits[id], points) })
  const parts = [
    part('problems', sum(open.map((r) => problemPoints[r.severity])), open.length, -1),
    part('late', late.length * LATE_POINTS, late.length, -1),
    part('conditions', sum(rough.map((s) => conditionPoints[levelOf(s)])), rough.length, -1),
    part('repairs', repaired.length * REPAIR_POINTS, repaired.length, 1),
  ]
  return { score: Math.round(Math.min(100, Math.max(0, 100 + sum(parts.map((p) => p.points))))), parts }
}

/** Sorts items into districts once, then answers "what is in this one". */
export function byDistrict<T>(items: T[], where: (item: T) => LatLng, districts: District[]) {
  const home = items.map((item) => districtAt(where(item), districts)?.id)
  return (id: DistrictId) => items.filter((_, i) => home[i] === id)
}

export interface CityPulse extends Pulse {
  districts: Record<DistrictId, Pulse>
}

export function cityPulse(reports: Report[], allSignals: CitySignal[], districts: District[], now: number, targets?: Record<Severity, number>): CityPulse {
  const signals = activeSignals(allSignals, reports)
  const reportsIn = byDistrict(reports, (r) => r.position, districts)
  const signalsIn = byDistrict(signals, (s) => s.at, districts)
  const each = districts.map((d) => [d.id, pulseOf(reportsIn(d.id), signalsIn(d.id), now, targets)] as const)
  const average = (pick: (p: Pulse) => number) => sum(each.map(([, p]) => pick(p))) / Math.max(1, each.length)
  return {
    score: Math.round(average((p) => p.score)),
    parts: (['problems', 'late', 'conditions', 'repairs'] as const).map((id, i) => ({
      id,
      points: average((p) => p.parts[i]!.points),
      count: sum(each.map(([, p]) => p.parts[i]!.count)),
    })),
    districts: Object.fromEntries(each) as Record<DistrictId, Pulse>,
  }
}

export interface PulseBand {
  label: string
  meaning: string
  /** The map colours districts by how bad things are, on the shared four-level scale. */
  level: Severity
}

export function pulseBand(score: number): PulseBand {
  if (score >= 80) return { label: 'Good', meaning: 'Most things work, and repairs keep up.', level: 'low' }
  if (score >= 60) return { label: 'Steady', meaning: 'Problems in places. The city is coping.', level: 'moderate' }
  if (score >= 40) return { label: 'Strained', meaning: 'Problems are arriving faster than repairs.', level: 'high' }
  return { label: 'In trouble', meaning: 'Several serious problems need attention now.', level: 'critical' }
}

/** One recorded score per district, per day. The server keeps these. */
export interface PulseDay {
  at: number
  scores: Record<DistrictId, number>
}

export interface TrendPoint {
  at: number
  score: number
}

/** Past days followed by the live score. Leave out `district` for the whole city. */
export function pulseTrend(history: PulseDay[], live: CityPulse, now: number, district?: DistrictId): TrendPoint[] {
  const score = (day: PulseDay) => (district ? day.scores[district] : Math.round(sum(Object.values(day.scores)) / Object.values(day.scores).length))
  return [...history.map((day) => ({ at: day.at, score: score(day) })), { at: now, score: district ? live.districts[district].score : live.score }]
}
