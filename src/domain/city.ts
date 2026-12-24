import { isOpen } from './community'
import { distance, inPolygon, middleOf, type LatLng } from './geo'
import { severityOrder } from './report'
import type { DepartmentId, Report, Severity } from './types'

/** What the city itself reports: districts, department zones, and readings from roads, drains and the grid. */

/* ---------- Districts and department zones ---------- */

export type DistrictId = 'south' | 'central' | 'east' | 'west' | 'korangi' | 'malir' | 'keamari'

export interface District {
  id: DistrictId
  name: string
  /** Where its name is written. Inside the built-up part, so it stays on screen. */
  label: LatLng
  ring: LatLng[]
}

export const districtName = (district: Pick<District, 'name'>) => `District ${district.name}`

/** The district a point is in. A point just outside every border, such as a jetty, goes to the nearest one. */
export function districtAt(position: LatLng, districts: District[]): District | undefined {
  const inside = districts.find((d) => inPolygon(position, d.ring))
  if (inside || !districts.length) return inside
  const gap = (d: District) => Math.min(...d.ring.map((p) => distance(p, position)))
  return districts.reduce((a, b) => (gap(b) < gap(a) ? b : a))
}

/** One office of a department and the districts it covers. Together, a department's zones cover the city. */
export interface Zone {
  id: string
  departmentId: DepartmentId
  name: string
  districts: DistrictId[]
}

/** The office of a department that covers a district. */
export const zoneFor = (zones: Zone[], departmentId: DepartmentId, districtId: DistrictId) => zones.find((z) => z.departmentId === departmentId && z.districts.includes(districtId))

/** About 60 metres, in degrees. Far enough to step over the hairline gaps between two traced borders. */
const NUDGE = 0.00055

/**
 * The outer edge of a zone as separate lines. Borders between two of its own districts are left out,
 * because nobody changes office when they cross them.
 */
export function zoneBorder(zone: Zone, districts: District[]): LatLng[][] {
  const lines: LatLng[][] = []
  for (const district of districts.filter((d) => zone.districts.includes(d.id))) {
    const { ring } = district
    let line: LatLng[] = []
    ring.forEach((from, i) => {
      const to = ring[(i + 1) % ring.length]!
      const [lat, lng] = middleOf([from, to])
      const [dLat, dLng] = [to[0] - from[0], to[1] - from[1]]
      const length = Math.hypot(dLat, dLng) || 1
      const sides: LatLng[] = [1, -1].map((way) => [lat + (way * dLng * NUDGE) / length, lng - (way * dLat * NUDGE) / length])
      const outside = sides.find((side) => !inPolygon(side, ring))
      const inner = outside && districts.some((d) => d !== district && zone.districts.includes(d.id) && inPolygon(outside, d.ring))
      if (inner) {
        if (line.length) lines.push(line)
        line = []
      } else {
        line = line.length ? [...line, to] : [from, to]
      }
    })
    if (line.length) lines.push(line)
  }
  return lines
}

/* ---------- Readings ---------- */

/** `soon` is a forecast, so anything drawn from it is AI output and must be tagged. */
export type When = 'now' | 'soon'
export interface Outlook {
  now: number
  soon: number
}
export const FORECAST_HOURS = 3

interface SignalBase {
  id: string
  title: string
  area: string
  /** Where its details open. */
  at: LatLng
  note: string
  updatedAt: number
  /** Citizen reports about the same problem. When all of them close, the reading is cleared too. */
  reportIds: string[]
}

export interface FloodSignal extends SignalBase { kind: 'flood'; ring: LatLng[]; depthCm: Outlook }
export interface TrafficSignal extends SignalBase { kind: 'traffic'; path: LatLng[]; usualKmh: number; speedKmh: Outlook; km: number }
export interface RoadSignal extends SignalBase {
  kind: 'road'
  path: LatLng[]
  hazard: 'works' | 'broken' | 'closed'
  until: string
  /** A department shut the whole road, so no vehicle gets through. Without it, a closure still leaves a way past. */
  shut?: boolean
}
export interface DrainSignal extends SignalBase { kind: 'drain'; path: LatLng[]; blocked: number }
export interface BinSignal extends SignalBase { kind: 'bin'; full: number; daysWaiting: number }
export interface PowerSignal extends SignalBase { kind: 'power'; ring: LatLng[]; homes: number; planned: boolean; startedAt: number; backAt: number | null }

export type CitySignal = FloodSignal | TrafficSignal | RoadSignal | DrainSignal | BinSignal | PowerSignal
export type SignalKind = CitySignal['kind']

/** The first step whose limit the value stays under. */
const step = (value: number, limits: [number, number, number]): Severity => severityOrder[limits.findIndex((l) => value < l)] ?? 'critical'

/** How bad a reading is, on the same four levels as a citizen report. */
export function levelOf(signal: CitySignal, when: When = 'now'): Severity {
  switch (signal.kind) {
    // A small car stalls in about 30 cm of water. Half a metre moves it.
    case 'flood': return step(signal.depthCm[when], [10, 25, 50])
    // Share of the usual speed that has been lost.
    case 'traffic': return step(1 - signal.speedKmh[when] / signal.usualKmh, [0.25, 0.5, 0.7])
    case 'road': return signal.hazard === 'closed' ? 'high' : 'moderate'
    case 'drain': return step(signal.blocked, [40, 60, 80])
    // Overflowing waste is a nuisance and a health risk, never an emergency by itself.
    case 'bin': return signal.full < 70 ? 'low' : signal.full < 110 ? 'moderate' : 'high'
    case 'power': return signal.planned ? 'low' : step(signal.homes, [400, 2500, 6000])
  }
}

/** Minutes a trip along this road takes beyond the usual. */
export const delayMinutes = (s: TrafficSignal, when: When) => Math.max(0, Math.round((s.km / s.speedKmh[when] - s.km / s.usualKmh) * 60))

export const rank = (level: Severity) => severityOrder.indexOf(level)

/** Drops readings whose citizen reports have all been dealt with, so a repair clears the map. */
export function activeSignals(signals: CitySignal[], reports: Report[]): CitySignal[] {
  const open = new Set(reports.filter(isOpen).map((r) => r.id))
  return signals.filter((s) => !s.reportIds.length || s.reportIds.some((id) => open.has(id)))
}

/* ---------- Map layers ---------- */

export type SignalLayerId = 'flood' | 'traffic' | 'roads' | 'waste' | 'power'
export type LayerId = 'reports' | 'heat' | 'pulse' | 'zones' | SignalLayerId

export const layerKinds: Record<SignalLayerId, SignalKind[]> = {
  flood: ['flood'],
  traffic: ['traffic'],
  roads: ['road'],
  waste: ['drain', 'bin'],
  power: ['power'],
}
export const signalLayers = Object.keys(layerKinds) as SignalLayerId[]
export const layerOf = (kind: SignalKind) => signalLayers.find((l) => layerKinds[l].includes(kind))!

/** Signals on a layer, worst first. */
export const signalsOn = (layer: SignalLayerId, signals: CitySignal[], when: When) =>
  signals.filter((s) => layerKinds[layer].includes(s.kind)).sort((a, b) => rank(levelOf(b, when)) - rank(levelOf(a, when)))

/** Only flooding and traffic can be forecast. Everything else is shown as it is now. */
export const forecastLayers: SignalLayerId[] = ['flood', 'traffic']
