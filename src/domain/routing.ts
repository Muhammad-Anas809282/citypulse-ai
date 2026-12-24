import { conditionsOn, hazardsOn, mayUse, priceRoads, timeOn, type Conditions, type Prices } from './conditions'
import {
  leaveHours, modeRules, travelModes, worryOf, worstLevel,
  type LeaveIn, type LeaveOption, type ModeRules, type RoadReport, type RouteHazard, type RouteOption, type RouteTag, type Step, type Stretch, type TravelMode, type Trip, type TripPlan, type Turn,
} from './commute'
import type { CitySignal } from './city'
import { distance, type LatLng } from './geo'
import { findWay, joints, pathOf, roadOf, samples, turnBetween, type Network, type Piece } from './network'
import { planBus, type OpenLine } from './transit'

/** Finds and compares ways across the city. A routing server can answer the same questions with the same shapes. */

/* ---------- One route ---------- */

/** Leaving the road network for a gate or a side street, minutes per metre. */
const offRoad = (by: TravelMode) => (by === 'walk' ? 1.25 / 78 : 1.3 / 260)

const turnCost = (network: Network, by: TravelMode) => (from: number, to: number) => {
  if (by === 'walk') return 0
  const angle = Math.abs(turnBetween(network.arrives[from]!, network.sets[to]!))
  if (roadOf(from) === roadOf(to) || angle > 165) return 2.5
  const same = network.roads[roadOf(from)]!.name === network.roads[roadOf(to)]!.name
  return angle > 50 ? 0.5 : same ? 0 : 0.08
}

export function search(network: Network, from: LatLng, to: LatLng, by: TravelMode, price: Float32Array | ((road: number) => number)): Piece[] | null {
  const allowed = (road: number) => mayUse(network, road, by)
  return findWay(network, joints(network, from, allowed), joints(network, to, allowed), {
    road: typeof price === 'function' ? price : (road) => price[road]!,
    turn: turnCost(network, by),
    offRoad: offRoad(by),
    anyDirection: by === 'walk',
  })
}

const turnOf = (angle: number): Turn => (Math.abs(angle) > 150 ? 'back' : Math.abs(angle) < 22 ? 'straight' : Math.abs(angle) < 50 ? (angle < 0 ? 'slight-left' : 'slight-right') : angle < 0 ? 'left' : 'right')

/** Short unnamed links between two named roads are part of the turn, not a road to announce. */
const WORTH_NAMING = 0.6

function stepsFor(network: Network, pieces: Piece[], minutesOf: (p: Piece) => number): Step[] {
  const groups: { name: string; pieces: Piece[]; km: number; minutes: number }[] = []
  for (const piece of pieces) {
    const road = network.roads[roadOf(piece.arc)]!
    const km = road.km * (piece.end - piece.start)
    const last = groups.at(-1)
    const joinsLast = last && (road.name === last.name || (!road.name && (road.cls === 'link' || km < WORTH_NAMING)))
    if (joinsLast) {
      last.pieces.push(piece)
      last.km += km
      last.minutes += minutesOf(piece)
    } else groups.push({ name: road.name, pieces: [piece], km, minutes: minutesOf(piece) })
  }
  // A few metres of another name, as at a roundabout, are not a step either.
  const kept: typeof groups = []
  for (const g of groups) {
    const last = kept.at(-1)
    if (last && (g.km < 0.12 || g.name === last.name)) {
      last.pieces.push(...g.pieces)
      last.km += g.km
      last.minutes += g.minutes
    } else kept.push(g)
  }
  return kept.map((g, i) => {
    const before = kept[i - 1]
    const first = g.pieces[0]!
    const turn = before ? turnOf(turnBetween(network.arrives[before.pieces.at(-1)!.arc]!, network.sets[first.arc]!)) : 'start'
    return { turn, name: g.name, km: g.km, minutes: g.minutes, at: pathOf(network, first)[0]! }
  })
}

export type RouteBody = Omit<RouteOption, 'id' | 'tags'>

/** Turns raw pieces of road into something a person can judge: time, trouble, and where to turn. */
export function describeWay(network: Network, now: Conditions, by: TravelMode, pieces: Piece[], ends?: { from: LatLng; to: LatLng }): RouteBody {
  const stretches: Stretch[] = []
  const hazards = new Map<string, RouteHazard & { points: LatLng[] }>()
  let [minutes, usualMinutes, km] = [0, 0, 0]
  const cost = turnCost(network, by)
  const minutesOf = (p: Piece) => {
    const t = timeOn(network, now, roadOf(p.arc), by)
    return (t.usual + t.jam + t.water + t.rough) * (p.end - p.start) + t.reports
  }
  pieces.forEach((piece, i) => {
    const road = roadOf(piece.arc)
    const share = piece.end - piece.start
    if (share <= 0) return
    const path = pathOf(network, piece)
    const turning = i ? cost(pieces[i - 1]!.arc, piece.arc) : 0
    const own = minutesOf(piece) + turning
    const troubles = hazardsOn(network, now, road, by)
    for (const h of troubles) {
      const known = hazards.get(h.id)
      const adds = h.kind === 'report' ? h.adds : h.adds * share
      if (known) {
        known.adds += adds
        known.points.push(...path)
        if (worstLevel([known.level, h.level]) !== known.level) Object.assign(known, { level: h.level, depthCm: h.depthCm, blocks: h.blocks || known.blocks })
      } else hazards.set(h.id, { ...h, adds, atMinute: minutes, at: path[0]!, points: [...path] })
    }
    // Water matters more than works, and works more than a queue.
    const main = troubles.filter((h) => h.level !== 'low').sort((a, b) => Number(b.kind === 'water') - Number(a.kind === 'water') || Number(worstLevel([a.level, b.level]) === b.level) - Number(worstLevel([a.level, b.level]) === a.level))[0]
    const last = stretches.at(-1)
    const level = main?.level ?? null
    if (last && (last.level === level || own < 0.12)) {
      last.path = [...last.path, ...path.slice(1)]
      last.km += network.roads[road]!.km * share
      last.minutes += own
    } else stretches.push({ path, km: network.roads[road]!.km * share, minutes: own, level, hazardId: main?.id })
    minutes += own
    usualMinutes += timeOn(network, now, road, by).usual * share + turning
    km += network.roads[road]!.km * share
  })
  // The short hop between a gate and the road.
  if (ends && stretches.length) {
    const [first, final] = [stretches[0]!, stretches.at(-1)!]
    const [start, finish] = [distance(ends.from, first.path[0]!), distance(ends.to, final.path.at(-1)!)]
    first.minutes += start * offRoad(by)
    final.minutes += finish * offRoad(by)
    const extra = (start + finish) * offRoad(by)
    for (const h of hazards.values()) h.atMinute += start * offRoad(by)
    minutes += extra
    usualMinutes += extra
    km += (start + finish) / 1000
  }
  const steps = stepsFor(network, pieces.filter((p) => p.end > p.start), minutesOf)
  const byName = new Map<string, number>()
  for (const s of steps) if (s.name) byName.set(s.name, (byName.get(s.name) ?? 0) + s.km)
  const list = [...hazards.values()].map(({ points, ...h }) => ({ ...h, at: points[Math.floor(points.length / 2)]! }))
  return {
    by, km, minutes, usualMinutes, steps, stretches,
    path: stretches.flatMap((s, i) => (i ? s.path.slice(1) : s.path)),
    via: [...byName].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name]) => name),
    // Small delays and damp roads are noise.
    hazards: list.filter((h) => h.level !== 'low' && (h.kind !== 'traffic' || h.adds >= 1.5)).sort((a, b) => a.atMinute - b.atMinute),
    passable: !list.some((h) => h.blocks),
  }
}

/* ---------- Comparing routes ---------- */

/** Share of one route that runs along another. Two sides of one road count as the same way. */
function overlap(a: LatLng[], b: LatLng[]): number {
  const cell = ([lat, lng]: LatLng, up = 0, right = 0) => (Math.round(lat / 0.0012) + up) * 100_000 + Math.round(lng / 0.0012) + right
  const near = new Set(samples(b, 0.0008).flatMap((p) => [-1, 0, 1].flatMap((up) => [-1, 0, 1].map((right) => cell(p, up, right)))))
  const own = samples(a, 0.0008)
  return own.filter((p) => near.has(cell(p))).length / own.length
}

const TOO_ALIKE = 0.74
/** Two ways that mostly share a road are still different if only one of them goes through the water. */
const sameTroubles = (a: RouteBody, b: RouteBody) => {
  const serious = (r: RouteBody) => r.hazards.filter((h) => h.blocks || h.level === 'high' || h.level === 'critical').map((h) => h.id).sort().join()
  return a.passable === b.passable && serious(a) === serious(b)
}
export const ROUTES_SHOWN = 3
/** What makes one route better than another: time, and how much there is to worry about. */
export const scoreOf = (r: Pick<RouteOption, 'minutes' | 'hazards'>) => r.minutes + worryOf(r.hazards)

/** The roads that tell a route apart from the others. The longest shared road helps nobody choose. */
function nameWay(route: RouteBody, others: RouteBody[]): string[] {
  const roads = new Map<string, number>()
  for (const s of route.steps) if (s.name) roads.set(s.name, (roads.get(s.name) ?? 0) + s.km)
  const shared = (name: string) => others.some((o) => o !== route && o.steps.some((s) => s.name === name && s.km > 0.4))
  return [...roads].sort(([a, x], [b, y]) => y * (shared(b) ? 1 : 4) - x * (shared(a) ? 1 : 4)).slice(0, 2).map(([name]) => name)
}

/** Orders routes, keeps the best few and says what each is good at. The usual way always stays, so people can see why to leave it. */
export function rankRoutes(options: (RouteBody & { usual: boolean })[]): RouteOption[] {
  const sorted = [...options].sort((a, b) => scoreOf(a) - scoreOf(b))
  const quickest = Math.min(...sorted.map((r) => r.minutes))
  let kept = sorted.filter((r, i) => i === 0 || r.usual || (r.minutes < quickest * 1.5 + 6 && (r.passable || !sorted[0]!.passable)))
  if (kept.length > ROUTES_SHOWN) {
    const usual = kept.find((r) => r.usual)
    kept = kept.slice(0, ROUTES_SHOWN)
    if (usual && !kept.includes(usual)) kept[ROUTES_SHOWN - 1] = usual
  }
  const least = (of: (r: RouteBody) => number) => kept.reduce((a, b) => (of(b) < of(a) ? b : a))
  const open = kept.some((r) => r.passable) ? kept.filter((r) => r.passable) : kept
  const fastest = open.reduce((a, b) => (b.minutes < a.minutes ? b : a))
  const calmest = least((r) => worryOf(r.hazards))
  const shortest = least((r) => r.km)
  return kept.map((r, i) => {
    const { usual, ...plain } = r
    const body = { ...plain, via: r.by === 'bus' ? r.via : nameWay(r, kept) }
    const tags: RouteTag[] = []
    if (i === 0) tags.push('recommended')
    if (kept.length > 1 && r === fastest) tags.push('fastest')
    if (kept.length > 1 && r === calmest && kept.some((o) => worryOf(o.hazards) > worryOf(r.hazards))) tags.push('calmest')
    if (kept.length > 1 && r === shortest) tags.push('shortest')
    if (usual) tags.push('usual')
    return { ...body, id: `${r.by}-${Math.round(r.km * 10)}-${body.via.join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, tags }
  })
}

function roadRoutes(network: Network, trip: Trip, now: Conditions, prices: Prices, quick: boolean): RouteOption[] {
  const { position: from } = trip.from
  const { position: to } = trip.to
  const found: { pieces: Piece[]; body: RouteBody; usual: boolean }[] = []
  const add = (pieces: Piece[] | null, usual = false) => {
    if (!pieces) return
    const body = describeWay(network, now, trip.by, pieces, { from, to })
    const twin = found.find((f) => sameTroubles(f.body, body) && overlap(body.path, f.body.path) > TOO_ALIKE)
    if (!twin) return void found.push({ pieces, body, usual })
    twin.usual ||= usual
    // Of two ways that are nearly the same, keep the better one.
    if (scoreOf(body) < scoreOf(twin.body)) Object.assign(twin, { pieces, body })
  }
  add(search(network, from, to, trip.by, prices.careful))
  if (!found.length) return []
  add(search(network, from, to, trip.by, prices.now))
  add(search(network, from, to, trip.by, prices.usual), true)
  if (!quick) {
    // Leaning away from roads already used brings up ways that are really different.
    const used = new Map<number, number>()
    for (let round = 0; round < 3; round++) {
      for (const f of found) for (const p of f.pieces) used.set(roadOf(p.arc), Math.min(2.4, (used.get(roadOf(p.arc)) ?? 1) + 0.45))
      add(search(network, from, to, trip.by, (road) => prices.careful[road]! * (used.get(road) ?? 1)))
    }
  }
  const arrive: Step = { turn: 'arrive', name: trip.to.name, km: 0, minutes: 0, at: to }
  return rankRoutes(found.map((f) => ({ ...f.body, usual: f.usual }))).map((r) => ({ ...r, steps: [...r.steps, arrive] }))
}

/** What makes a later trip worse: the hazard that grows most between now and then. */
function worsening(today: RouteOption, then: RouteOption[]): string | null {
  const before = new Map(today.hazards.map((h) => [h.id, h]))
  // Water that turns people away counts for more than the minutes it adds.
  const weight = (h: RouteHazard) => h.adds + (h.kind === 'water' ? worryOf([h]) : 0)
  const routes = [then[0]!, ...then.filter((r) => r.tags.includes('usual'))]
  const grown = routes.flatMap((r) => r.hazards).map((h) => ({ title: h.title, by: weight(h) - (before.has(h.id) ? weight(before.get(h.id)!) : 0) })).sort((x, y) => y.by - x.by)[0]
  return grown && grown.by >= 1 ? grown.title : null
}

/** The city as a journey sees it. */
export interface RoadState {
  signals: CitySignal[]
  reports: RoadReport[]
}

export interface Planner {
  /** New readings, reports or rules. Everything planned after this uses them. */
  setCity: (state: RoadState, rules?: Record<TravelMode, ModeRules>) => void
  /** `brief` leaves out other times and other ways of travelling, for checking many trips quickly. */
  plan: (trip: Trip, now: number, options?: { brief?: boolean }) => TripPlan
}

/** Answers trip questions about one city. Work that several answers share is done once. */
export function createPlanner(network: Network, lines: OpenLine[]): Planner {
  let state: RoadState = { signals: [], reports: [] }
  let limits = modeRules
  let known = new Map<LeaveIn, { now: Conditions; prices: Map<TravelMode, Prices> }>()
  const at = (hours: LeaveIn) => {
    const own = known.get(hours) ?? { now: conditionsOn(network, state.signals, state.reports, hours, limits), prices: new Map() }
    known.set(hours, own)
    return own
  }
  const routesFor = (trip: Trip, by: TravelMode, hours: LeaveIn, quick: boolean): RouteOption[] => {
    const { now, prices } = at(hours)
    const own = { ...trip, by }
    if (by === 'bus') return planBus(network, lines, own, now)
    const price = prices.get(by) ?? priceRoads(network, now, by)
    prices.set(by, price)
    return roadRoutes(network, own, now, price, quick)
  }
  return {
    setCity: (next, rules = modeRules) => {
      state = next
      limits = rules
      known = new Map()
    },
    plan: (trip, now, { brief = false } = {}) => {
      const routes = routesFor(trip, trip.by, trip.leaveIn, brief)
      const usual = routes.find((r) => r.tags.includes('usual')) ?? routes[0]
      const leave = (brief ? [] : leaveHours).flatMap((hours): LeaveOption[] => {
        const then = hours === trip.leaveIn ? routes : routesFor(trip, trip.by, hours, true)
        const best = then[0]
        if (!best) return []
        return [{ hours, minutes: best.minutes, passable: best.passable, level: worstLevel(best.hazards.map((h) => h.level)), because: hours > trip.leaveIn ? worsening(routes[0]!, then) : null }]
      })
      const modes = Object.fromEntries((brief ? [] : travelModes).map((by) => {
        const best = by === trip.by ? routes[0] : routesFor(trip, by, trip.leaveIn, true)[0]
        return [by, best ? { minutes: best.minutes, passable: best.passable } : null]
      }))
      return { trip, routes, usualMinutes: usual?.usualMinutes ?? 0, leave, modes, madeAt: now }
    },
  }
}
