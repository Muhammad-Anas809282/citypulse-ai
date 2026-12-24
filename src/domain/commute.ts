import { onClock, weekdayOf } from './clock'
import { distanceToLine, type LatLng } from './geo'
import type { Report, Severity } from './types'

/** Trips, routes, saved commutes and journeys. The words people see live with the screens. */

/* ---------- Travel methods ---------- */

export type TravelMode = 'car' | 'motorbike' | 'rickshaw' | 'bus' | 'walk'
export const travelModes: TravelMode[] = ['car', 'motorbike', 'rickshaw', 'bus', 'walk']

export interface ModeRules {
  /** Water this deep stops the trip, in centimetres. A route never crosses it if any other way exists. */
  wadeCm: number
  /** Share of the traffic slowdown this method feels. A motorbike filters past a queue, a walker ignores it. */
  jam: number
  /** Speed against a car on an empty road. */
  pace: number
  topKmh: number
  /** May use motorways and expressways. */
  motorway: boolean
}

/**
 * Depths are cautious on purpose. Small cars stall in about 30 cm. Two wheels lose grip long before that,
 * and an open manhole cannot be seen in any of it.
 */
export const modeRules: Record<TravelMode, ModeRules> = {
  car: { wadeCm: 30, jam: 1, pace: 1, topKmh: 80, motorway: true },
  motorbike: { wadeCm: 20, jam: 0.5, pace: 1.02, topKmh: 50, motorway: false },
  rickshaw: { wadeCm: 20, jam: 0.85, pace: 0.85, topKmh: 38, motorway: false },
  bus: { wadeCm: 45, jam: 1, pace: 0.78, topKmh: 45, motorway: true },
  walk: { wadeCm: 25, jam: 0, pace: 1, topKmh: 4.7, motorway: false },
}

/* ---------- Trips ---------- */

export type PlaceKind = 'home' | 'study' | 'work' | 'health' | 'travel' | 'shop' | 'landmark' | 'area' | 'pin' | 'me'

export interface Place {
  id: string
  name: string
  area: string
  position: LatLng
  kind: PlaceKind
  /** Other things people call it, such as "KU". */
  also?: string
}

/** "gulshan e iqbal" and "Gulshan-e-Iqbal" are the same place. */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Places that match what someone typed, best first. Every word has to match something. */
export function findPlaces(query: string, places: Place[], limit = 7): Place[] {
  const words = plain(query).split(' ').filter(Boolean)
  if (!words.length) return []
  return places
    .map((place) => {
      const name = plain(place.name)
      const all = ` ${name} ${plain(place.also ?? '')} ${plain(place.area)}`
      if (!words.every((w) => all.includes(w))) return { place, score: 0 }
      const typed = words.join(' ')
      return { place, score: (name === typed || plain(place.also ?? '').split(' ').includes(typed) ? 8 : 0) + (name.startsWith(typed) ? 4 : 0) + words.filter((w) => ` ${name}`.includes(` ${w}`)).length * 2 + 1 }
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.place.name.length - b.place.name.length)
    .slice(0, limit)
    .map((m) => m.place)
}

/** The place without its landmark: "Quaidabad", not "Quaidabad, below the railway line". */
export const shortPlace = (title: string) => title.split(/,| and the /)[0]!

/** The parts of a citizen report that a journey cares about. */
export type RoadReport = Pick<Report, 'id' | 'title' | 'category' | 'severity' | 'status' | 'position'>

/** How far ahead conditions can be forecast, in whole hours. */
export const leaveHours = [0, 1, 2, 3] as const
export type LeaveIn = (typeof leaveHours)[number]

export interface Trip {
  from: Place
  to: Place
  by: TravelMode
  /** Hours from now. Anything above zero uses the forecast, so its result is AI output. */
  leaveIn: LeaveIn
}

/** Nobody needs a planner for this, in metres. */
export const TOO_CLOSE = 150

export type TripProblem = 'from' | 'to' | 'same'
export function tripProblem(from: Place | null, to: Place | null, metres: number): TripProblem | null {
  if (!from) return 'from'
  if (!to) return 'to'
  return metres < TOO_CLOSE ? 'same' : null
}

/* ---------- Routes ---------- */

export type HazardKind = 'water' | 'traffic' | 'road' | 'report'

/** Something on the way that costs time or is not safe. */
export interface RouteHazard {
  id: string
  kind: HazardKind
  level: Severity
  title: string
  at: LatLng
  /** Minutes after setting off. */
  atMinute: number
  /** Extra minutes compared with a normal day. */
  adds: number
  depthCm?: number
  /** Deeper than this travel method can cross. */
  blocks: boolean
  /** The city reading or the citizen report it came from. */
  signalId?: string
  reportId?: string
}

/** A piece of a route that feels the same all the way along. */
export interface Stretch {
  path: LatLng[]
  km: number
  minutes: number
  /** Null when nothing is wrong. */
  level: Severity | null
  hazardId?: string
  /** Walked, on a trip that is mostly by bus. */
  foot?: boolean
}

export type Turn = 'start' | 'straight' | 'slight-left' | 'left' | 'slight-right' | 'right' | 'back' | 'walk' | 'board' | 'arrive'
export interface Step {
  turn: Turn
  /** The road, bus line or place. Empty when the map has no name for it. */
  name: string
  km: number
  minutes: number
  at: LatLng
  /** Where to get off a bus. */
  until?: string
  /** Stops ridden, on a bus. */
  stops?: number
}

export type RouteTag = 'recommended' | 'fastest' | 'calmest' | 'shortest' | 'usual'

export interface RouteOption {
  id: string
  by: TravelMode
  path: LatLng[]
  km: number
  minutes: number
  /** The same route on a normal day. */
  usualMinutes: number
  /** The roads or bus lines most of it uses, longest first. */
  via: string[]
  stretches: Stretch[]
  hazards: RouteHazard[]
  steps: Step[]
  /** False when water on it is too deep for this travel method. */
  passable: boolean
  tags: RouteTag[]
}

export interface LeaveOption {
  hours: LeaveIn
  minutes: number
  passable: boolean
  /** The worst thing on the best route at that time. */
  level: Severity | null
  /** What gets worse on today's best route by then. */
  because: string | null
}

export interface TripPlan {
  trip: Trip
  /** Best first. Empty when this travel method cannot make the trip. */
  routes: RouteOption[]
  /** What the trip takes on a normal day. */
  usualMinutes: number
  leave: LeaveOption[]
  /** The best time by every travel method, for the same moment. Null where one cannot make the trip. */
  modes: Partial<Record<TravelMode, { minutes: number; passable: boolean } | null>>
  madeAt: number
}

const order: Severity[] = ['low', 'moderate', 'high', 'critical']
export const worstLevel = (levels: (Severity | null)[]): Severity | null =>
  levels.reduce<Severity | null>((worst, l) => (l && (!worst || order.indexOf(l) > order.indexOf(worst)) ? l : worst), null)

/** Minutes of extra worry a hazard is worth. Used to weigh a calmer road against a quicker one. */
const worry: Record<Severity, number> = { low: 0, moderate: 2, high: 6, critical: 14 }
/** Water close to the limit is worth a real detour. Readings are never exact, and a stalled car costs more than time. */
const DEEP_WATER = 20
/** Time is already counted, so a queue adds no worry of its own. */
export const worryOf = (hazards: RouteHazard[]) =>
  hazards.reduce((sum, h) => sum + (h.blocks ? 120 : h.kind === 'traffic' ? 0 : h.kind === 'water' && h.level === 'high' ? DEEP_WATER : worry[h.level]), 0)

/** The deepest water on a route, in centimetres. */
export const deepest = (route: Pick<RouteOption, 'hazards'>) => Math.max(0, ...route.hazards.map((h) => h.depthCm ?? 0))

/** Minutes beyond a normal day, never negative. */
export const delayOf = (route: Pick<RouteOption, 'minutes'>, usualMinutes: number) => Math.max(0, Math.round(route.minutes) - Math.round(usualMinutes))

/** "18 min", "1 h 5 min". */
export function formatMinutes(minutes: number): string {
  const total = Math.max(1, Math.round(minutes))
  const [hours, rest] = [Math.floor(total / 60), total % 60]
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${rest} min`
}

/** Leaving now is easiest, so another time has to be clearly better to be worth suggesting. */
const WORTH_WAITING = 5
export function betterTime(leave: LeaveOption[], chosen: LeaveIn): LeaveOption | null {
  const own = leave.find((l) => l.hours === chosen)
  const best = leave.filter((l) => l.passable).sort((a, b) => a.minutes - b.minutes || a.hours - b.hours)[0]
  if (!own || !best || best.hours === chosen) return null
  return !own.passable || own.minutes - best.minutes >= WORTH_WAITING ? best : null
}

/* ---------- Saved commutes ---------- */

export type CommuteKind = 'work' | 'study' | 'home' | 'other'
/** 0 is Sunday, as in JavaScript dates. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6
/** The working week, Monday first. */
export const weekOrder: Weekday[] = [1, 2, 3, 4, 5, 6, 0]

export interface CommuteAlerts {
  on: boolean
  /** Tell me when the trip takes this many minutes longer than usual. */
  delay: 10 | 20 | 30
  /** Tell me about any water on the way, however short the delay. */
  water: boolean
  /** Tell me about new citizen reports on the way. */
  reports: boolean
}

export interface Commute {
  id: string
  ownerId: string
  name: string
  kind: CommuteKind
  from: Place
  to: Place
  by: TravelMode
  days: Weekday[]
  /** 24-hour clock, "08:15". */
  leaveAt: string
  alerts: CommuteAlerts
  createdAt: number
}

export const defaultAlerts: CommuteAlerts = { on: true, delay: 10, water: true, reports: true }
export const COMMUTE_NAME_MAX = 30

export interface CommuteDraft {
  name: string
  days: Weekday[]
  leaveAt: string
}
export function commuteProblems({ name, days, leaveAt }: CommuteDraft): Partial<Record<keyof CommuteDraft, string>> {
  const text = name.trim()
  return {
    ...(!text ? { name: 'Give this commute a name.' } : text.length > COMMUTE_NAME_MAX && { name: `Use ${COMMUTE_NAME_MAX} characters or fewer.` }),
    ...(!days.length && { days: 'Choose at least one day.' }),
    ...(!/^([01]\d|2[0-3]):[0-5]\d$/.test(leaveAt) && { leaveAt: 'Enter a time, such as 08:15.' }),
  }
}

/** When this commute next sets off. */
export function nextDeparture(commute: Pick<Commute, 'days' | 'leaveAt'>, now: number, zone?: string): number | null {
  const [hour = 0, minute = 0] = commute.leaveAt.split(':').map(Number)
  for (let ahead = 0; ahead <= 7; ahead++) {
    const at = onClock(now, { days: ahead, hour, minute }, zone)
    if (at > now && commute.days.includes(weekdayOf(at, zone) as Weekday)) return at
  }
  return null
}

const HOUR = 3_600_000
/** A commute that leaves within the forecast is checked for that time. Anything later is checked as things stand now. */
export function leaveInFor(commute: Pick<Commute, 'days' | 'leaveAt'>, now: number, zone?: string): LeaveIn {
  const next = nextDeparture(commute, now, zone)
  const hours = next === null ? 0 : Math.round((next - now) / HOUR)
  return hours <= 3 ? (hours as LeaveIn) : 0
}

/** How a saved commute looks at one moment. */
export interface CommuteCheck {
  commuteId: string
  leaveIn: LeaveIn
  /** The way they normally go. */
  usual: RouteOption
  best: RouteOption
  usualMinutes: number
  delay: number
  level: Severity | null
  /** A different way that is worth taking today. */
  better: RouteOption | null
  checkedAt: number
}

/** A detour has to earn its place: clearly quicker, or the usual way is under water. */
const WORTH_SWITCHING = 4
export function checkCommute(commuteId: string, plan: TripPlan): CommuteCheck | null {
  const best = plan.routes[0]
  if (!best) return null
  const usual = plan.routes.find((r) => r.tags.includes('usual')) ?? best
  const delay = delayOf(usual, plan.usualMinutes)
  const worst = worstLevel(usual.hazards.map((h) => h.level))
  const byDelay: Severity | null = delay >= 30 ? 'high' : delay >= 10 ? 'moderate' : null
  return {
    commuteId, usual, best, delay, leaveIn: plan.trip.leaveIn, usualMinutes: plan.usualMinutes, checkedAt: plan.madeAt,
    level: usual.passable ? worstLevel([byDelay, worst]) : 'critical',
    better: best.id !== usual.id && (!usual.passable || usual.minutes - best.minutes >= WORTH_SWITCHING || worryOf(usual.hazards) - worryOf(best.hazards) >= 6) ? best : null,
  }
}

export type AlertReason = 'blocked' | 'water' | 'delay' | 'report'
/** Why a commute deserves an alert, strongest reason first, or null when it can stay quiet. */
export function alertReason({ alerts }: Pick<Commute, 'alerts'>, check: CommuteCheck): AlertReason | null {
  if (!alerts.on) return null
  if (!check.usual.passable) return 'blocked'
  if (alerts.water && check.usual.hazards.some((h) => h.kind === 'water' && h.level !== 'low')) return 'water'
  if (check.delay >= alerts.delay) return 'delay'
  if (alerts.reports && check.usual.hazards.some((h) => h.kind === 'report' && h.level !== 'low')) return 'report'
  return null
}

/** Alerts go out in the half hour before setting off, once a day. */
export const ALERT_LEAD = 30 * 60_000
export function alertDue(commute: Pick<Commute, 'days' | 'leaveAt' | 'alerts'>, lastAlertAt: number | undefined, now: number, zone?: string): boolean {
  const next = nextDeparture(commute, now, zone)
  return commute.alerts.on && next !== null && next - now <= ALERT_LEAD && (lastAlertAt === undefined || next - lastAlertAt > ALERT_LEAD)
}

/* ---------- Journeys ---------- */

export interface Journey {
  id: string
  ownerId: string
  commuteId?: string
  from: Place
  to: Place
  by: TravelMode
  startedAt: number
  /** What it really took. */
  minutes: number
  /** What the planner said when they set off. */
  expected: number
  /** What their usual way would have taken at that moment. */
  usualWay: number
  km: number
  via: string[]
  /** Hazards on the usual way that this route went around. */
  avoided: string[]
}

export interface JourneyStats {
  trips: number
  km: number
  /** Minutes not spent on the usual way. */
  saved: number
  avoided: number
  /** Share of trips that arrived within five minutes of the plan, 0 to 1. */
  onTime: number
}

const CLOSE_ENOUGH = 5
export function journeyStats(journeys: Journey[]): JourneyStats {
  const sum = (of: (j: Journey) => number) => journeys.reduce((n, j) => n + of(j), 0)
  return {
    trips: journeys.length,
    km: sum((j) => j.km),
    saved: Math.round(sum((j) => Math.max(0, j.usualWay - j.minutes))),
    avoided: sum((j) => j.avoided.length),
    onTime: journeys.length ? sum((j) => Number(Math.abs(j.minutes - j.expected) <= CLOSE_ENOUGH)) / journeys.length : 0,
  }
}

/** The weekday that is clearly slower than the rest, once there are enough trips to say so. */
export function slowestDay(journeys: Journey[]): { day: Weekday; extra: number } | null {
  if (journeys.length < 6) return null
  const mean = (list: Journey[]) => list.reduce((n, j) => n + j.minutes, 0) / list.length
  const days = weekOrder
    .map((day) => ({ day, own: journeys.filter((j) => new Date(j.startedAt).getDay() === day), rest: journeys.filter((j) => new Date(j.startedAt).getDay() !== day) }))
    .filter((d) => d.own.length >= 2 && d.rest.length >= 2)
    .map((d) => ({ day: d.day, extra: Math.round(mean(d.own) - mean(d.rest)) }))
    .sort((a, b) => b.extra - a.extra)
  return days[0] && days[0].extra >= 4 ? days[0] : null
}

/** A trip under way. */
export interface ActiveJourney {
  ownerId: string
  trip: Trip
  route: RouteOption
  usualWay: number
  avoided: string[]
  commuteId?: string
  startedAt: number
  /** Demo only. Minutes skipped to show the whole trip quickly. */
  skipped: number
}

export const minutesInto = (journey: Pick<ActiveJourney, 'startedAt' | 'skipped'>, now: number) => Math.max(0, (now - journey.startedAt) / 60_000 + journey.skipped)

/** The next thing to watch for, and how long until it. */
export function nextHazard(route: Pick<RouteOption, 'hazards'>, minute: number): { hazard: RouteHazard; inMinutes: number } | null {
  const hazard = route.hazards.find((h) => h.atMinute > minute)
  return hazard ? { hazard, inMinutes: hazard.atMinute - minute } : null
}

/** A report this close to a route is on it, in metres. */
const ON_THE_WAY = 90
/** Reports that arrived on the route since the trip began. */
export const newOnTheWay = (journey: Pick<ActiveJourney, 'route' | 'startedAt'>, reports: (RoadReport & { createdAt: number })[]) =>
  reports.filter((r) => r.createdAt > journey.startedAt && r.severity !== 'low' && ['flooding', 'road', 'signal', 'safety'].includes(r.category) && distanceToLine(r.position, journey.route.path) < ON_THE_WAY)

/** Named hazards that one route has and another goes around. */
export const avoidedBy = (chosen: RouteOption, usual: RouteOption) =>
  usual.hazards.filter((h) => h.level !== 'low' && h.kind !== 'traffic' && !chosen.hazards.some((c) => c.id === h.id)).map((h) => h.title)

/* ---------- What the AI makes of a trip ---------- */

export interface RouteTip {
  id: string
  kind: 'water' | 'time' | 'method' | 'care'
  title: string
  body: string
  /** A change to the trip that follows the advice. */
  act?: { label: string; change: Partial<Pick<Trip, 'by' | 'leaveIn'>> }
}
export interface RouteReading {
  title: string
  body: string
  tips: RouteTip[]
  /** 0 to 1. */
  confidence: number
}

/** Where someone is after some minutes on a route. */
export function pointAt(route: Pick<RouteOption, 'stretches'>, minute: number): LatLng {
  let passed = 0
  for (const s of route.stretches) {
    if (passed + s.minutes >= minute) {
      const share = s.minutes ? Math.max(0, minute - passed) / s.minutes : 0
      const lengths = s.path.slice(1).map((p, i) => Math.hypot(p[0] - s.path[i]![0], p[1] - s.path[i]![1]))
      let left = share * lengths.reduce((a, b) => a + b, 0)
      for (const [i, length] of lengths.entries()) {
        const [a, b] = [s.path[i]!, s.path[i + 1]!]
        if (left <= length) {
          const t = length ? left / length : 0
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        }
        left -= length
      }
      return s.path.at(-1)!
    }
    passed += s.minutes
  }
  return route.stretches.at(-1)!.path.at(-1)!
}
