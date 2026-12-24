import { delayMinutes, districtAt, FORECAST_HOURS, levelOf, rank, type CitySignal, type District, type DrainSignal, type FloodSignal, type PowerSignal, type TrafficSignal } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { isLate } from '@/domain/explorer'
import { distance, distanceToLine, formatDistance } from '@/domain/geo'
import type { Insight } from '@/domain/insight'
import type { Department, Report, Severity } from '@/domain/types'
import { refusing } from '../refusing'

export interface InsightInput {
  reports: Report[]
  signals: CitySignal[]
  districts: District[]
  departments: Department[]
  now: number
}

type Found = Insight & { weight: number }
const of = <K extends CitySignal['kind']>(signals: CitySignal[], kind: K) => signals.filter((s): s is Extract<CitySignal, { kind: K }> => s.kind === kind)
/** The place without its landmark: "Quaidabad", not "Quaidabad, below the railway line". */
const shortName = (s: CitySignal) => s.title.split(',')[0]!
/** "3 reports", "1 report". */
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Deep water beside a nearly blocked drain: clearing one fixes the other. */
function blockedDrain(floods: FloodSignal[], drains: DrainSignal[], reports: Report[]): Found | null {
  const pairs = floods.flatMap((f) => drains.filter((d) => d.blocked >= 60).map((d) => ({ f, d, metres: distanceToLine(f.at, d.path) }))).filter((p) => p.metres < 1600 && rank(levelOf(p.f)) >= 2)
  const best = pairs.sort((a, b) => b.f.depthCm.now + b.d.blocked - (a.f.depthCm.now + a.d.blocked))[0]
  if (!best) return null
  const { f, d, metres } = best
  const near = reports.filter((r) => isOpen(r) && r.category === 'flooding' && distance(r.position, f.at) < 2600)
  return {
    id: `drain-${f.id}`, level: levelOf(f), confidence: 0.86, weight: 90 + d.blocked / 10,
    title: `Clearing ${d.title} would help ${f.area} most`,
    body: `Water is ${f.depthCm.now} cm deep, ${formatDistance(metres)} from a drain that is ${d.blocked}% blocked. Pumping alone will not last while the drain is full.`,
    reportIds: near.map((r) => r.id), signalIds: [f.id, d.id],
    show: { layers: ['reports', 'flood', 'waste'], when: 'now', points: f.ring },
  }
}

/** Places that look fine now and will not in a few hours. */
function risingWater(floods: FloodSignal[]): Found | null {
  const rising = floods.filter((f) => rank(levelOf(f, 'soon')) >= 2 && rank(levelOf(f, 'soon')) > rank(levelOf(f))).sort((a, b) => b.depthCm.soon - b.depthCm.now - (a.depthCm.soon - a.depthCm.now))
  if (!rising.length) return null
  const [first, second] = rising
  const level: Severity = rising.reduce<Severity>((worst, f) => (rank(levelOf(f, 'soon')) > rank(worst) ? levelOf(f, 'soon') : worst), 'high')
  return {
    id: 'rising', level, confidence: 0.71, weight: 84 + rising.length,
    title: `Water may rise in ${count(rising.length, 'place')} within ${FORECAST_HOURS} hours`,
    body: `${shortName(first!)} could go from ${first!.depthCm.now} to ${first!.depthCm.soon} cm${second ? `, and ${shortName(second)} from ${second.depthCm.now} to ${second.depthCm.soon} cm` : ''}. Cars start to stall at 30 cm.`,
    reportIds: rising.flatMap((f) => f.reportIds), signalIds: rising.map((f) => f.id),
    show: { layers: ['flood'], when: 'soon', points: rising.map((f) => f.at) },
  }
}

/** One reported problem that is slowing a whole road. */
function chokePoint(roads: TrafficSignal[], reports: Report[]): Found | null {
  const pairs = roads
    .filter((t) => delayMinutes(t, 'now') >= 5)
    .flatMap((t) => reports.filter((r) => isOpen(r) && rank(r.severity) >= 1 && ['road', 'signal', 'flooding', 'safety'].includes(r.category) && distanceToLine(r.position, t.path) < 260).map((r) => ({ t, r })))
  const best = pairs.sort((a, b) => delayMinutes(b.t, 'now') - delayMinutes(a.t, 'now') || rank(b.r.severity) - rank(a.r.severity))[0]
  if (!best) return null
  const { t, r } = best
  return {
    id: `choke-${t.id}`, level: levelOf(t), confidence: 0.79, weight: 80 + Math.min(9, delayMinutes(t, 'now') / 5),
    title: `One problem adds ${delayMinutes(t, 'now')} minutes to ${shortName(t)}`,
    body: `“${r.title}” sits on this road. Traffic moves at ${t.speedKmh.now} km/h instead of the usual ${t.usualKmh}, so a repair here helps everyone behind it.`,
    reportIds: [r.id], signalIds: [t.id],
    show: { layers: ['reports', 'traffic'], when: 'now', points: t.path },
  }
}

/** Late work piling up at one department. */
function backlog(reports: Report[], districts: District[], departments: Department[], now: number): Found | null {
  const late = reports.filter((r) => isLate(r, now))
  const best = departments.map((d) => ({ d, late: late.filter((r) => r.departmentId === d.id).sort((a, b) => a.createdAt - b.createdAt) })).sort((a, b) => b.late.length - a.late.length)[0]
  if (!best || best.late.length < 2) return null
  const { d, late: own } = best
  const open = reports.filter((r) => isOpen(r) && r.departmentId === d.id).length
  const places = new Set(own.map((r) => districtAt(r.position, districts)?.id)).size
  return {
    id: `late-${d.id}`, level: 'high', confidence: 0.92, weight: 78 + Math.min(8, own.length),
    title: `${d.shortName} is falling behind on repairs`,
    body: `${own.length} of its ${open} open reports are past their target time, in ${count(places, 'district')}. The longest wait is “${own[0]!.title}”.`,
    reportIds: own.map((r) => r.id), signalIds: [],
    show: { layers: ['reports', 'zones'], when: 'now', points: own.map((r) => r.position) },
  }
}

/** No power and dark streets, close together, matter more after sunset. */
function darkArea(outages: PowerSignal[], reports: Report[]): Found | null {
  const best = outages
    .filter((o) => !o.planned)
    .map((o) => ({ o, lights: reports.filter((r) => isOpen(r) && r.category === 'streetlight' && distance(r.position, o.at) < 2500) }))
    .sort((a, b) => b.lights.length - a.lights.length || b.o.homes - a.o.homes)[0]
  if (!best?.lights.length) return null
  const { o, lights } = best
  return {
    id: `dark-${o.id}`, level: 'moderate', confidence: 0.64, weight: 60 + lights.length,
    title: `${o.area} may be very dark tonight`,
    body: `${o.homes.toLocaleString('en-GB')} homes have no power, and ${count(lights.length, 'streetlight report')} nearby ${lights.length === 1 ? 'is' : 'are'} still open. Fixing the lights before the feeder returns would help people walking home.`,
    reportIds: lights.map((r) => r.id), signalIds: [o.id],
    show: { layers: ['reports', 'power'], when: 'now', points: [...o.ring, ...lights.map((r) => r.position)] },
  }
}

/** Simulated reading. Every sentence is worked out from the data on the map, so a new report can change it. */
export function readCity({ reports, signals, districts, departments, now }: InsightInput, limit = 4): Insight[] {
  const floods = of(signals, 'flood')
  return [
    blockedDrain(floods, of(signals, 'drain'), reports),
    risingWater(floods),
    chokePoint(of(signals, 'traffic'), reports),
    backlog(reports, districts, departments, now),
    darkArea(of(signals, 'power'), reports),
  ]
    .filter((x): x is Found => x !== null)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map(({ weight: _, ...insight }) => insight)
}

export interface InsightService {
  read: (input: InsightInput) => Promise<Insight[]>
}

/** Swap for a Gemini call that returns the same shape. */
const simulated: InsightService = {
  read: async (input) => {
    await new Promise((resolve) => setTimeout(resolve, 900))
    return readCity(input)
  },
}
export const insightService: InsightService = import.meta.env.VITE_DATA_MODE === 'live' ? refusing<InsightService>() : simulated
