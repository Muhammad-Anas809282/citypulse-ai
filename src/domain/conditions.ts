import { rank, type CitySignal, type FloodSignal, type RoadSignal, type TrafficSignal } from './city'
import { modeRules, type LeaveIn, type ModeRules, type RoadReport, type RouteHazard, type TravelMode } from './commute'
import { isOpen } from './community'
import { distanceToLine, inPolygon, middleOf, type LatLng } from './geo'
import { bearing, joints, lengthOf, roadsAround, samples, type Network, type RoadClass } from './network'
import type { CategoryId, Severity } from './types'

/** Lays the city's readings and people's reports over the road network, and prices each road for a way of travelling. */

/** A car's speed on an ordinary day, where no reading says otherwise. */
const usualKmh: Record<RoadClass, number> = { motorway: 58, trunk: 37, primary: 30, secondary: 24, tertiary: 18, link: 22 }

type RoadReading = FloodSignal | TrafficSignal | RoadSignal
const onRoads = (s: CitySignal): s is RoadReading => s.kind === 'flood' || s.kind === 'traffic' || s.kind === 'road'

interface Match {
  road: number
  /** Share of the road that is affected. */
  share: number
  /** Depth here against the deepest part of the zone, 0 to 1. */
  deep: number
}

/** Readings follow the main road, not the lanes beside it. */
const mainRoad = (cls: RoadClass) => cls !== 'tertiary' && cls !== 'link'

const roadsNear = (network: Network, points: LatLng[]) => {
  const [lats, lngs] = [points.map((p) => p[0]), points.map((p) => p[1])]
  return roadsAround(network, [Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)], 0.002)
}

/** Water pools in the middle and thins out towards the edge of a flooded area. The reading is for the deepest part. */
const EDGE_DEPTH = 0.3
const depthAcross = (ring: LatLng[]) => {
  const shore = [...ring, ring[0]!]
  const middle = distanceToLine([ring.reduce((n, p) => n + p[0], 0) / ring.length, ring.reduce((n, p) => n + p[1], 0) / ring.length], shore)
  return (p: LatLng) => EDGE_DEPTH + (1 - EDGE_DEPTH) * Math.min(1, distanceToLine(p, shore) / (middle * 0.5 || 1))
}

function matchRoads(network: Network, signal: RoadReading): Match[] {
  const found: Match[] = []
  if (signal.kind === 'flood') {
    const depth = depthAcross(signal.ring)
    for (const road of roadsNear(network, signal.ring)) {
      const r = network.roads[road]!
      if (r.high) continue
      const points = samples(r.path)
      const wet = points.filter((p) => inPolygon(p, signal.ring))
      if (wet.length) found.push({ road, share: wet.length / points.length, deep: Math.max(...wet.map(depth)) })
    }
    return found
  }
  const legs = signal.path.slice(1).map((p, i) => ({ line: [signal.path[i]!, p], heading: bearing(signal.path[i]!, p) }))
  for (const road of roadsNear(network, signal.path)) {
    const r = network.roads[road]!
    if (!mainRoad(r.cls)) continue
    const middle = r.path.length > 2 ? r.path[Math.floor(r.path.length / 2)]! : middleOf(r.path)
    const heading = bearing(r.path[0]!, r.path.at(-1)!)
    const beside = legs.some((l) => {
      const apart = Math.abs(((l.heading - heading + 270) % 180) - 90)
      return apart < 30 && distanceToLine(middle, l.line) < 65
    })
    if (beside) found.push({ road, share: 1, deep: 1 })
  }
  return found
}

const matches = new WeakMap<Network, WeakMap<CitySignal, Match[]>>()
/** Matching is slow and readings rarely move, so each answer is kept as long as the reading is. */
function matchesOf(network: Network, signal: RoadReading): Match[] {
  let own = matches.get(network)
  if (!own) matches.set(network, (own = new WeakMap()))
  let list = own.get(signal)
  if (!list) own.set(signal, (list = matchRoads(network, signal)))
  return list
}

/** Reports that change a journey. A leaking pipe or a full bin does not. */
const matters: Partial<Record<CategoryId, (by: TravelMode) => boolean>> = {
  flooding: () => true,
  road: () => true,
  signal: (by) => by !== 'walk',
  safety: () => true,
  electricity: (by) => by === 'walk' || by === 'motorbike',
}
/** Minutes a reported problem costs whoever drives past, by how serious it is. */
const reportMinutes: Partial<Record<CategoryId, [number, number, number, number]>> = {
  flooding: [0, 1, 3, 6],
  road: [0, 0.5, 1.5, 3],
  signal: [0.5, 1, 3, 5],
}
/** A report is on a road when it is this close to it, in metres. */
const REPORT_REACH = 70

export interface Conditions {
  /** Hours ahead. Above zero, everything here is a forecast. */
  hours: number
  usual: Float32Array
  kmh: Float32Array
  depth: Float32Array
  wet: Float32Array
  flood: (FloodSignal | undefined)[]
  traffic: (TrafficSignal | undefined)[]
  works: (RoadSignal | undefined)[]
  reports: Map<number, RoadReport[]>
  /** What stops and slows each way of travelling. */
  rules: Record<TravelMode, ModeRules>
}

/** Between two known moments, a reading is assumed to change steadily. */
export const readingAt = ({ now, soon }: { now: number; soon: number }, hours: number) => now + ((soon - now) * hours) / 3

/** A reading as it should stand some hours from now. */
export function signalAt(signal: CitySignal, hours: number): CitySignal {
  if (signal.kind === 'flood') { const cm = Math.round(readingAt(signal.depthCm, hours)); return { ...signal, depthCm: { now: cm, soon: cm } } }
  if (signal.kind === 'traffic') { const kmh = Math.round(readingAt(signal.speedKmh, hours)); return { ...signal, speedKmh: { now: kmh, soon: kmh } } }
  return signal
}

export function conditionsOn(network: Network, signals: CitySignal[], reports: RoadReport[], hours: LeaveIn, rules = modeRules): Conditions {
  const count = network.roads.length
  const usual = Float32Array.from(network.roads, (r) => usualKmh[r.cls])
  const made: Conditions = { hours, usual, kmh: usual.slice(), depth: new Float32Array(count), wet: new Float32Array(count), flood: [], traffic: [], works: [], reports: new Map(), rules }
  const covered = new Set<string>()
  for (const signal of signals.filter(onRoads)) {
    signal.reportIds.forEach((id) => covered.add(id))
    for (const { road, share, deep } of matchesOf(network, signal)) {
      if (signal.kind === 'traffic') {
        usual[road] = signal.usualKmh
        made.kmh[road] = readingAt(signal.speedKmh, hours)
        made.traffic[road] = signal
      } else if (signal.kind === 'road') made.works[road] = signal
      else if (readingAt(signal.depthCm, hours) * deep > made.depth[road]!) {
        made.depth[road] = readingAt(signal.depthCm, hours) * deep
        made.wet[road] = share
        made.flood[road] = signal
      }
    }
  }
  // A reading and a report about the same water are one hazard, and the reading knows more.
  for (const report of reports.filter((r) => isOpen(r) && !covered.has(r.id) && matters[r.category])) {
    const [spot] = joints(network, report.position, () => true)
    if (spot && spot.metres <= REPORT_REACH) made.reports.set(spot.road, [...(made.reports.get(spot.road) ?? []), report])
  }
  return made
}

/* ---------- What a road costs one kind of traveller ---------- */

/** How bad water is for a way of travelling. The same puddle is nothing to a bus and a fall for a motorbike. */
export function waterLevel(depthCm: number, by: TravelMode, rules = modeRules): Severity {
  const share = depthCm / rules[by].wadeCm
  return share >= 1 ? 'critical' : share >= 0.7 ? 'high' : share >= 0.35 ? 'moderate' : 'low'
}
/** Less than this is a wet road, not a hazard. */
const DAMP = 5

export const jamLevel = (lost: number): Severity => (lost >= 0.7 ? 'critical' : lost >= 0.5 ? 'high' : lost >= 0.25 ? 'moderate' : 'low')
const worksLevel = (works: RoadSignal, by: TravelMode): Severity => (works.hazard === 'closed' ? 'high' : works.hazard === 'broken' && by === 'motorbike' ? 'high' : 'moderate')

/** Minutes lost by driving up to a closed road and turning back. Enough to choose almost any other way. */
const TURN_BACK = 20

/** Where the minutes on one road go. */
export interface RoadTime {
  usual: number
  jam: number
  water: number
  /** Broken surface or works, when no speed reading already includes them, and closures. */
  rough: number
  reports: number
}

export function timeOn(network: Network, now: Conditions, road: number, by: TravelMode): RoadTime {
  const { km } = network.roads[road]!
  const rules = now.rules[by]
  const speed = (kmh: number) => (by === 'walk' ? rules.topKmh : Math.min(rules.topKmh, kmh * rules.pace))
  const usual = (km / speed(now.usual[road]!)) * 60
  const lost = now.kmh[road]! / now.usual[road]!
  const jammed = usual / Math.min(1, lost) ** rules.jam
  const depth = now.depth[road]!
  const wet = depth > DAMP ? jammed * now.wet[road]! * (1 / (1 - 0.65 * Math.min(1, depth / rules.wadeCm)) - 1) : 0
  const works = now.works[road]
  // Shared over the closed stretch, so a long closure costs the same as a short one.
  const shut = works?.shut && by !== 'walk' ? TURN_BACK * Math.min(1, (km * 1000) / Math.max(1, lengthOf(works.path))) : 0
  const rough = shut + (works && !now.traffic[road] && by !== 'walk' ? jammed * (works.hazard === 'closed' ? 0.5 : 0.2) : 0)
  const reports = (now.reports.get(road) ?? []).reduce((sum, r) => sum + (matters[r.category]!(by) && by !== 'walk' ? (reportMinutes[r.category]?.[rank(r.severity)] ?? 0) : 0), 0)
  return { usual, jam: jammed - usual, water: wet, rough, reports }
}

export interface Prices {
  usual: Float32Array
  now: Float32Array
  /** Time, plus what the risk on the road is worth in minutes. */
  careful: Float32Array
}

const worryPer: Record<Severity, number> = { low: 0, moderate: 3, high: 8, critical: 18 }
/** Water near the limit has to be worth going around. */
const waterWorry: Record<Severity, number> = { low: 0, moderate: 3, high: 24, critical: 24 }
/** Added to a road under water that is too deep. Anything dry is better, but a way out always exists. */
const TOO_DEEP = 90

export const mayUse = (network: Network, road: number, by: TravelMode) => modeRules[by].motorway || !network.roads[road]!.carsOnly

export function priceRoads(network: Network, now: Conditions, by: TravelMode): Prices {
  const count = network.roads.length
  const prices: Prices = { usual: new Float32Array(count), now: new Float32Array(count), careful: new Float32Array(count) }
  for (let road = 0; road < count; road++) {
    if (!mayUse(network, road, by)) {
      prices.usual[road] = prices.now[road] = prices.careful[road] = Infinity
      continue
    }
    const { km } = network.roads[road]!
    const time = timeOn(network, now, road, by)
    const depth = now.depth[road]!
    const total = time.usual + time.jam + time.water + time.rough + time.reports
    const blocked = depth >= now.rules[by].wadeCm ? TOO_DEEP : 0
    const water = depth > DAMP ? waterWorry[waterLevel(depth, by, now.rules)] * Math.min(1, now.wet[road]! * km * 3) : 0
    const site = now.works[road]
    const works = site ? worryPer[worksLevel(site, by)] * Math.min(1, km) * 0.6 : 0
    const reports = (now.reports.get(road) ?? []).reduce((sum, r) => sum + (matters[r.category]!(by) ? worryPer[r.severity] : 0), 0)
    prices.usual[road] = time.usual
    prices.now[road] = total + blocked
    prices.careful[road] = total + blocked + water + works + reports
  }
  return prices
}

/** Everything wrong on one road, for one way of travelling. */
export function hazardsOn(network: Network, now: Conditions, road: number, by: TravelMode): Omit<RouteHazard, 'atMinute' | 'at'>[] {
  const time = timeOn(network, now, road, by)
  const found: Omit<RouteHazard, 'atMinute' | 'at'>[] = []
  const [flood, traffic, works, depth] = [now.flood[road], now.traffic[road], now.works[road], now.depth[road]!]
  if (flood && depth > DAMP) {
    found.push({ id: flood.id, kind: 'water', level: waterLevel(depth, by, now.rules), title: flood.title, adds: time.water, depthCm: Math.round(depth), blocks: depth >= now.rules[by].wadeCm, signalId: flood.id, reportId: flood.reportIds[0] })
  }
  if (works) found.push({ id: works.id, kind: 'road', level: worksLevel(works, by), title: works.title, adds: time.rough, blocks: false, signalId: works.id, reportId: works.reportIds[0] })
  if (traffic && now.rules[by].jam > 0) {
    const level = jamLevel(1 - (now.kmh[road]! / now.usual[road]!) ** now.rules[by].jam)
    if (level !== 'low') found.push({ id: traffic.id, kind: 'traffic', level, title: traffic.title, adds: time.jam, blocks: false, signalId: traffic.id, reportId: traffic.reportIds[0] })
  }
  for (const r of now.reports.get(road) ?? []) {
    if (matters[r.category]!(by)) found.push({ id: r.id, kind: 'report', level: r.severity, title: r.title, adds: by === 'walk' ? 0 : (reportMinutes[r.category]?.[rank(r.severity)] ?? 0), blocks: false, reportId: r.id })
  }
  return found
}
