import { timeOn, type Conditions } from './conditions'
import { modeRules, type RouteOption, type Step, type Stretch, type Trip } from './commute'
import { distance, type LatLng } from './geo'
import { roadOf, type Network, type Piece } from './network'
import { describeWay, rankRoutes, search, type RouteBody } from './routing'

/** Journeys by bus: walk to a stop, ride, perhaps change once, walk on. */

export interface BusStop {
  name: string
  position: LatLng
}

export interface BusLine {
  id: string
  name: string
  stops: BusStop[]
  /** Minutes between buses. */
  every: number
  /** Runs in its own lane, so queues do not touch it. */
  ownLane: boolean
}

/** A line laid on the road network. `there[i]` is the way from stop i to the next, `back[i]` the way home. */
export interface OpenLine extends BusLine {
  there: Piece[][]
  back: Piece[][]
}

export function openLines(network: Network, lines: BusLine[]): OpenLine[] {
  const minutes = (road: number) => {
    const r = network.roads[road]!
    // Buses keep to big roads even where a side street is shorter.
    return r.carsOnly ? Infinity : (r.km / 25) * 60 * (r.cls === 'tertiary' ? 2.2 : 1)
  }
  return lines.map((line) => {
    const hops = line.stops.slice(1).map((to, i) => [line.stops[i]!.position, to.position] as const)
    return {
      ...line,
      there: hops.map(([a, b]) => search(network, a, b, 'bus', minutes) ?? []),
      back: hops.map(([a, b]) => search(network, b, a, 'bus', minutes) ?? []),
    }
  })
}

/** How far people walk to a stop, in metres. */
const WALK_REACH = 1700
const CHANGE_REACH = 380
/** Doors, tickets and pulling out again. */
const STOP_MINUTES = 0.5
const OWN_LANE_KMH = 27
/** Water too deep for a bus stops it rather than sending it round, once for each flooded place. */
const HELD = 25
const metresPerMinute = 78
const walkMinutes = (metres: number) => (metres * 1.25) / metresPerMinute

interface Ride {
  line: OpenLine
  from: number
  to: number
}

const hopsOf = ({ line, from, to }: Ride) => (to > from ? line.there.slice(from, to) : line.back.slice(to, from).reverse())

/** `usual` leaves out everything that is only true today. */
function rideMinutes(network: Network, now: Conditions, ride: Ride, usual = false): number {
  let total = 0
  const held = new Set<string>()
  for (const hop of hopsOf(ride)) {
    total += STOP_MINUTES
    for (const p of hop) {
      const road = roadOf(p.arc)
      const share = p.end - p.start
      const t = timeOn(network, now, road, 'bus')
      if (usual) {
        total += ride.line.ownLane ? (network.roads[road]!.km / OWN_LANE_KMH) * 60 * share : t.usual * share
        continue
      }
      total += ride.line.ownLane ? (network.roads[road]!.km / OWN_LANE_KMH) * 60 * share + t.water * 0.5 * share : (t.usual + t.jam + t.water + t.rough) * share + t.reports
      const flood = now.flood[road]
      if (flood && now.depth[road]! >= modeRules.bus.wadeCm && !held.has(flood.id)) {
        held.add(flood.id)
        total += HELD
      }
    }
  }
  return total
}

interface Journey {
  rides: Ride[]
  minutes: number
}

function journeys(network: Network, lines: OpenLine[], from: LatLng, to: LatLng, now: Conditions): Journey[] {
  const near = (line: OpenLine, place: LatLng) =>
    line.stops.map((s, i) => ({ i, metres: distance(s.position, place) })).filter((s) => s.metres <= WALK_REACH).sort((a, b) => a.metres - b.metres).slice(0, 2)
  const starts = lines.flatMap((line) => near(line, from).map((s) => ({ line, ...s })))
  const ends = lines.flatMap((line) => near(line, to).map((s) => ({ line, ...s })))
  const wait = (line: OpenLine) => line.every / 2
  const found: Journey[] = []
  for (const a of starts) {
    for (const b of ends) {
      const walks = walkMinutes(a.metres) + walkMinutes(b.metres)
      if (a.line === b.line) {
        if (a.i !== b.i) {
          const ride = { line: a.line, from: a.i, to: b.i }
          found.push({ rides: [ride], minutes: walks + wait(a.line) + rideMinutes(network, now, ride) })
        }
        continue
      }
      // The best place to change between these two lines.
      let best: Journey | null = null
      a.line.stops.forEach((off, i) => b.line.stops.forEach((on, k) => {
        const metres = distance(off.position, on.position)
        if (metres > CHANGE_REACH || i === a.i || k === b.i) return
        const rides = [{ line: a.line, from: a.i, to: i }, { line: b.line, from: k, to: b.i }]
        const minutes = walks + walkMinutes(metres) + wait(a.line) + wait(b.line) + rides.reduce((n, r) => n + rideMinutes(network, now, r), 0)
        if (!best || minutes < best.minutes) best = { rides, minutes }
      }))
      if (best) found.push(best)
    }
  }
  // One answer for each combination of lines.
  const byLines = new Map<string, Journey>()
  for (const j of found.sort((a, b) => a.minutes - b.minutes)) {
    const key = j.rides.map((r) => r.line.id).join('>')
    if (!byLines.has(key)) byLines.set(key, j)
  }
  return [...byLines.values()].slice(0, 4)
}

function describeJourney(network: Network, now: Conditions, trip: Trip, { rides }: Journey): RouteBody {
  const stretches: Stretch[] = []
  const steps: Step[] = []
  const hazards = new Map<string, RouteOption['hazards'][number]>()
  let [minutes, usualMinutes, km] = [0, 0, 0]

  const walk = (from: LatLng, to: LatLng, towards: string) => {
    const metres = distance(from, to) * 1.25
    if (metres < 30) return
    const pieces = metres > 260 ? search(network, from, to, 'walk', (road) => (network.roads[road]!.km * 1000) / metresPerMinute) : null
    const way = pieces && describeWay(network, now, 'walk', pieces, { from, to })
    // A side street the network does not know is often shorter than the way round by the main road.
    const direct = !way || way.km * 1000 > metres * 1.7
    const path = direct ? [from, to] : [from, ...way.path, to]
    const own = direct ? metres / metresPerMinute : way.minutes
    const length = direct ? metres / 1000 : way.km
    stretches.push({ path, km: length, minutes: own, level: null, foot: true })
    steps.push({ turn: 'walk', name: towards, km: length, minutes: own, at: from })
    if (!direct) for (const h of way.hazards) if (h.level !== 'low') hazards.set(h.id, { ...h, atMinute: minutes + h.atMinute })
    minutes += own
    usualMinutes += own
    km += length
  }

  let here = trip.from.position
  for (const ride of rides) {
    const { line } = ride
    const [on, off] = [line.stops[ride.from]!, line.stops[ride.to]!]
    walk(here, on.position, on.name)
    const wait = line.every / 2
    const way = describeWay(network, now, 'bus', hopsOf(ride).flat())
    const own = rideMinutes(network, now, ride)
    const stops = Math.abs(ride.to - ride.from)
    steps.push({ turn: 'board', name: line.name, km: way.km, minutes: wait + own, at: on.position, until: off.name, stops })
    // Waiting is shown as part of the ride, so the parts still add up to the whole.
    const scale = way.minutes ? own / way.minutes : 1
    way.stretches.forEach((s, i) => {
      const queue = line.ownLane && way.hazards.find((h) => h.id === s.hazardId)?.kind === 'traffic'
      stretches.push({ ...s, minutes: s.minutes * scale + (i ? 0 : wait), ...(queue && { level: null, hazardId: undefined }) })
    })
    for (const h of way.hazards) if (!(line.ownLane && h.kind === 'traffic')) hazards.set(h.id, { ...h, atMinute: minutes + wait + h.atMinute * scale })
    minutes += wait + own
    usualMinutes += wait + rideMinutes(network, now, ride, true)
    km += way.km
    here = off.position
  }
  walk(here, trip.to.position, trip.to.name)
  const list = [...hazards.values()].sort((a, b) => a.atMinute - b.atMinute)
  return {
    by: 'bus', km, minutes, usualMinutes, steps, stretches, hazards: list,
    path: stretches.flatMap((s) => s.path),
    via: rides.map((r) => r.line.name),
    passable: !list.some((h) => h.blocks),
  }
}

/** Ways to make a trip by bus, best first. Empty when no line comes close enough. */
export function planBus(network: Network, lines: OpenLine[], trip: Trip, now: Conditions): RouteOption[] {
  const found = journeys(network, lines, trip.from.position, trip.to.position, now)
  if (!found.length) return []
  const bodies = found.map((j) => ({ ...describeJourney(network, now, trip, j), usual: false }))
  // The bus people normally take is the one that is best on a normal day.
  const usual = bodies.reduce((a, b) => (b.usualMinutes < a.usualMinutes ? b : a))
  usual.usual = true
  return rankRoutes(bodies)
}
