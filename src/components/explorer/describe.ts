import { Car, CloudRain, Droplets, Flame, Gauge, MapPinned, OctagonAlert, TrafficCone, Trash2, Waves, Zap, type LucideIcon } from 'lucide-react'
import { delayMinutes, FORECAST_HOURS, type CitySignal, type LayerId, type SignalKind, type When } from '@/domain/city'
import type { HeatMode, AgeFilter, StateFilter } from '@/domain/explorer'
import type { PulsePartId } from '@/domain/pulse'
import { duration } from '@/lib/time'

/** The words and symbols of the map, in one place. */

export const layerText: Record<LayerId, { label: string; detail: string; icon: LucideIcon }> = {
  reports: { label: 'Citizen reports', detail: 'Every problem people have sent in', icon: OctagonAlert },
  heat: { label: 'Heatmap', detail: 'Where reports gather. Follows your filters', icon: Flame },
  flood: { label: 'Flood risk', detail: 'Standing water, and where it may rise', icon: Waves },
  traffic: { label: 'Traffic', detail: 'Speed on main roads against the usual', icon: Car },
  roads: { label: 'Road hazards', detail: 'Closures, works and broken surfaces', icon: TrafficCone },
  waste: { label: 'Drains and waste', detail: 'Blocked nullahs and full collection points', icon: Trash2 },
  power: { label: 'Power cuts', detail: 'Homes without electricity', icon: Zap },
  pulse: { label: 'Pulse by district', detail: 'Each district coloured by its score', icon: Gauge },
  zones: { label: 'Department zones', detail: 'Which office is responsible where', icon: MapPinned },
}

export const signalIcon: Record<SignalKind, LucideIcon> = { flood: Waves, traffic: Car, road: TrafficCone, drain: Droplets, bin: Trash2, power: Zap }
export const signalName: Record<SignalKind, string> = { flood: 'Flood risk', traffic: 'Traffic', road: 'Road hazard', drain: 'Drain', bin: 'Collection point', power: 'Power cut' }
const hazardName = { closed: 'Closed', works: 'Road works', broken: 'Broken surface' } as const

export const whenOptions: { value: When; label: string; icon?: LucideIcon }[] = [
  { value: 'now', label: 'Now' },
  { value: 'soon', label: `In ${FORECAST_HOURS} hours`, icon: CloudRain },
]
export const heatOptions: { value: HeatMode; label: string }[] = [
  { value: 'danger', label: 'Danger' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'waiting', label: 'Waiting' },
]
export const heatMeaning: Record<HeatMode, string> = {
  danger: 'Warmer where the problems are more serious.',
  confirmed: 'Warmer where more people have confirmed.',
  waiting: 'Warmer where people have waited longest.',
}
export const stateOptions: { value: StateFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'Both' },
]
export const ageOptions: { value: AgeFilter; label: string }[] = [
  { value: 'any', label: 'Any time' },
  { value: 'day', label: 'Last 24 hours' },
  { value: 'three-days', label: 'Last 3 days' },
  { value: 'week', label: 'Last 7 days' },
]
export const confirmedOptions = [
  { value: '0', label: 'Anyone' },
  { value: '10', label: '10 or more' },
  { value: '50', label: '50 or more' },
]

export const partText: Record<PulsePartId, { label: (count: number) => string }> = {
  problems: { label: (n) => `${n} open ${n === 1 ? 'problem' : 'problems'}` },
  late: { label: (n) => `${n} ${n === 1 ? 'repair' : 'repairs'} past target` },
  conditions: { label: (n) => `${n} rough ${n === 1 ? 'condition' : 'conditions'} now` },
  repairs: { label: (n) => `${n} confirmed ${n === 1 ? 'repair' : 'repairs'} this week` },
}

const homes = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

/** The one number that matters, short enough for a marker. */
export function signalFigure(s: CitySignal, when: When): string {
  switch (s.kind) {
    case 'flood': return `${s.depthCm[when]} cm`
    case 'traffic': return `+${delayMinutes(s, when)} min`
    case 'road': return hazardName[s.hazard]
    case 'drain': return `${s.blocked}% blocked`
    case 'bin': return `${s.full}% full`
    case 'power': return `${homes(s.homes)} homes`
  }
}

export interface Fact {
  label: string
  value: string
  /** Produced by a model, so it gets a tag. */
  forecast?: boolean
}

export function signalFacts(s: CitySignal, now: number): Fact[] {
  const soon = `In ${FORECAST_HOURS} hours`
  switch (s.kind) {
    case 'flood': return [
      { label: 'Water now', value: `${s.depthCm.now} cm` },
      { label: soon, value: `${s.depthCm.soon} cm`, forecast: true },
    ]
    case 'traffic': return [
      { label: 'Speed now', value: `${s.speedKmh.now} km/h` },
      { label: 'Usual speed', value: `${s.usualKmh} km/h` },
      { label: 'Extra time now', value: `${delayMinutes(s, 'now')} min` },
      { label: soon, value: `${delayMinutes(s, 'soon')} min extra`, forecast: true },
    ]
    case 'road': return [{ label: 'Hazard', value: hazardName[s.hazard] }, { label: 'Until', value: s.until }]
    case 'drain': return [{ label: 'Blocked', value: `${s.blocked}%` }]
    case 'bin': return [{ label: 'Full', value: `${s.full}%` }, { label: 'Last lifted', value: s.daysWaiting === 0 ? 'Today' : `${s.daysWaiting} ${s.daysWaiting === 1 ? 'day' : 'days'} ago` }]
    case 'power': return [
      { label: 'Homes without power', value: s.homes.toLocaleString('en-GB') },
      { label: s.planned ? 'Planned, started' : 'Started', value: `${duration(now - s.startedAt)} ago` },
      { label: 'Expected back', value: s.backAt === null ? 'Not known yet' : s.backAt > now ? `In ${duration(s.backAt - now)}` : 'Any time now' },
    ]
  }
}
