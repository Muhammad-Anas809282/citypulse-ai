import { distance, type LatLng } from './geo'

/** A road network and the shortest way through it. No idea here of floods, traffic or people. */

export type RoadClass = 'motorway' | 'trunk' | 'primary' | 'secondary' | 'tertiary' | 'link'
export const roadClasses: RoadClass[] = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'link']

export interface Road {
  from: number
  to: number
  path: LatLng[]
  km: number
  cls: RoadClass
  /** Empty when the map has no name in Latin letters. */
  name: string
  /** Open in both directions. */
  both: boolean
  /** On a bridge, so street water does not reach it. */
  high: boolean
  /** Closed to motorbikes, rickshaws and people on foot. */
  carsOnly: boolean
}

/** A road driven one way: twice the road's number, plus one when driven backwards. */
export type Arc = number
export const roadOf = (arc: Arc) => arc >> 1
export const backwards = (arc: Arc) => (arc & 1) === 1

export interface Network {
  nodes: LatLng[]
  roads: Road[]
  /** Arcs leaving each node. */
  leaving: Arc[][]
  /** Compass bearing at the start and end of each arc, in degrees. */
  sets: Float32Array
  arrives: Float32Array
  /** Roads by map square, so a place does not have to look at the whole city. */
  squares: Map<number, number[]>
}

/** Side of a map square, in degrees: about 550 metres. */
const SQUARE = 0.005
const squareAt = (lat: number, lng: number) => Math.floor(lat / SQUARE) * 100_000 + Math.floor(lng / SQUARE)
/** Roads that pass within `reach` degrees of a box. May include a few that do not. */
export function roadsAround({ squares }: Network, [south, west]: LatLng, [north, east]: LatLng, reach = 0): number[] {
  const found = new Set<number>()
  for (let lat = south - reach; lat < north + reach + SQUARE; lat += SQUARE) {
    for (let lng = west - reach; lng < east + reach + SQUARE; lng += SQUARE) for (const road of squares.get(squareAt(lat, lng)) ?? []) found.add(road)
  }
  return [...found]
}

export const lengthOf = (path: LatLng[]) => path.slice(1).reduce((sum, p, i) => sum + distance(path[i]!, p), 0)

/** Points along a path no further apart than `step` degrees, so a long straight road is not judged by its two ends. */
export function samples(path: LatLng[], step = 0.0004): LatLng[] {
  return path.flatMap((p, i) => {
    const next = path[i + 1]
    if (!next) return [p]
    const count = Math.max(1, Math.ceil(Math.hypot(next[0] - p[0], next[1] - p[1]) / step))
    return Array.from({ length: count }, (_, k): LatLng => [p[0] + ((next[0] - p[0]) * k) / count, p[1] + ((next[1] - p[1]) * k) / count])
  })
}

const flat = Math.cos((24.9 * Math.PI) / 180)
export const bearing = (a: LatLng, b: LatLng) => ((Math.atan2((b[1] - a[1]) * flat, b[0] - a[0]) * 180) / Math.PI + 360) % 360
/** Turn from one bearing to another. Negative is left. */
export const turnBetween = (from: number, to: number) => ((to - from + 540) % 360) - 180

export function buildNetwork(nodes: LatLng[], roads: Road[]): Network {
  const leaving: Arc[][] = nodes.map(() => [])
  const sets = new Float32Array(roads.length * 2)
  const arrives = new Float32Array(roads.length * 2)
  const squares = new Map<number, number[]>()
  roads.forEach((r, i) => {
    for (const key of new Set(samples(r.path, SQUARE / 3).map(([lat, lng]) => squareAt(lat, lng)))) {
      const own = squares.get(key)
      if (own) own.push(i)
      else squares.set(key, [i])
    }
    const [first, last] = [bearing(r.path[0]!, r.path[1]!), bearing(r.path.at(-2)!, r.path.at(-1)!)]
    leaving[r.from]!.push(i * 2)
    if (r.both) leaving[r.to]!.push(i * 2 + 1)
    sets[i * 2] = first
    arrives[i * 2] = last
    sets[i * 2 + 1] = (last + 180) % 360
    arrives[i * 2 + 1] = (first + 180) % 360
  })
  return { nodes, roads, leaving, sets, arrives, squares }
}

/* ---------- Joining a place to the network ---------- */

/** The spot on a road nearest to a place. */
export interface Joint {
  road: number
  /** How far along the road, 0 to 1. */
  along: number
  metres: number
}

function onto(point: LatLng, path: LatLng[]): { metres: number; along: number } {
  let best = { metres: Infinity, at: 0 }
  let passed = 0
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!]
    const [dx, dy] = [(b[1] - a[1]) * flat, b[0] - a[0]]
    const [px, py] = [(point[1] - a[1]) * flat, point[0] - a[0]]
    const length = Math.hypot(dx, dy)
    const t = length ? Math.min(1, Math.max(0, (px * dx + py * dy) / (length * length))) : 0
    const metres = Math.hypot(px - t * dx, py - t * dy) * 111_195
    if (metres < best.metres) best = { metres, at: passed + t * length }
    passed += length
  }
  return { metres: best.metres, along: passed ? best.at / passed : 0 }
}

/** Both sides of a divided road, but not the next street over. */
const SAME_SPOT = 45

/** The closest roads a person could set off from. */
export function joints(network: Network, place: LatLng, allowed: (road: number) => boolean): Joint[] {
  const near: Joint[] = []
  for (const reach of [0.006, 0.03]) {
    for (const i of roadsAround(network, place, place, reach)) {
      const r = network.roads[i]!
      if (r.high || r.cls === 'motorway' || r.cls === 'link' || !allowed(i)) continue
      const { metres, along } = onto(place, r.path)
      if (metres < reach * 111_195) near.push({ road: i, along, metres })
    }
    if (near.length) break
  }
  near.sort((a, b) => a.metres - b.metres)
  return near.filter((j) => j.metres <= near[0]!.metres + SAME_SPOT).slice(0, 4)
}

/* ---------- The search ---------- */

export interface Piece {
  arc: Arc
  /** The part of the road that is used, in the direction of travel. */
  start: number
  end: number
}

export interface SearchCosts {
  /** Minutes, or anything like minutes, to drive a whole road. */
  road: (road: number) => number
  /** Extra for turning from one arc into the next. */
  turn: (from: Arc, to: Arc) => number
  /** Reaching the road from a place, per metre. */
  offRoad: number
  /** One-way signs do not apply to people on foot. */
  anyDirection?: boolean
}

class Heap {
  private keys: number[] = []
  private items: number[] = []
  get size() {
    return this.items.length
  }
  push(item: number, key: number) {
    let i = this.items.length
    this.keys.push(key)
    this.items.push(item)
    while (i > 0) {
      const up = (i - 1) >> 1
      if (this.keys[up]! <= key) break
      this.keys[i] = this.keys[up]!
      this.items[i] = this.items[up]!
      i = up
    }
    this.keys[i] = key
    this.items[i] = item
  }
  pop(): [item: number, key: number] {
    const top: [number, number] = [this.items[0]!, this.keys[0]!]
    const key = this.keys.pop()!
    const item = this.items.pop()!
    const size = this.items.length
    if (size) {
      let i = 0
      for (;;) {
        let down = i * 2 + 1
        if (down >= size) break
        if (down + 1 < size && this.keys[down + 1]! < this.keys[down]!) down++
        if (this.keys[down]! >= key) break
        this.keys[i] = this.keys[down]!
        this.items[i] = this.items[down]!
        i = down
      }
      this.keys[i] = key
      this.items[i] = item
    }
    return top
  }
}

/** Dijkstra over arcs, so turns can be priced. Returns null when there is no way through. */
export function findWay(network: Network, from: Joint[], to: Joint[], costs: SearchCosts): Piece[] | null {
  const { roads, leaving } = network
  const best = new Float64Array(roads.length * 2).fill(Infinity)
  const before = new Int32Array(roads.length * 2).fill(-1)
  const heap = new Heap()
  /** The share of an arc covered when entering at `along` of the road. */
  const entry = (arc: Arc, along: number) => (backwards(arc) ? 1 - along : along)
  const ways = (road: number): Arc[] => (roads[road]!.both || costs.anyDirection ? [road * 2, road * 2 + 1] : [road * 2])

  const starts = new Map<Arc, number>()
  for (const j of from) {
    for (const arc of ways(j.road)) {
      const at = entry(arc, j.along)
      const cost = j.metres * costs.offRoad + (1 - at) * costs.road(j.road)
      if (cost < best[arc]!) {
        best[arc] = cost
        starts.set(arc, at)
        heap.push(arc, cost)
      }
    }
  }
  const goals = new Map<Arc, { at: number; metres: number }>()
  for (const j of to) for (const arc of ways(j.road)) goals.set(arc, { at: entry(arc, j.along), metres: j.metres })

  let end: { arc: Arc; cost: number; from: Arc | null } | null = null
  // Both places on one road, the right way round.
  for (const [arc, at] of starts) {
    const goal = goals.get(arc)
    if (!goal || goal.at < at) continue
    const own = from.find((j) => j.road === roadOf(arc))!
    const cost = own.metres * costs.offRoad + (goal.at - at) * costs.road(roadOf(arc)) + goal.metres * costs.offRoad
    if (!end || cost < end.cost) end = { arc, cost, from: null }
  }

  const done = new Uint8Array(roads.length * 2)
  while (heap.size) {
    const [arc, cost] = heap.pop()
    if (done[arc]) continue
    done[arc] = 1
    if (end && cost >= end.cost) break
    const node = backwards(arc) ? roads[roadOf(arc)]!.from : roads[roadOf(arc)]!.to
    const onward = costs.anyDirection ? everyArc(network, node) : leaving[node]!
    for (const next of onward) {
      const reached = cost + costs.turn(arc, next)
      const goal = goals.get(next)
      if (goal) {
        const total = reached + goal.at * costs.road(roadOf(next)) + goal.metres * costs.offRoad
        if (!end || total < end.cost) end = { arc: next, cost: total, from: arc }
      }
      if (done[next]) continue
      const whole = reached + costs.road(roadOf(next))
      if (whole < best[next]!) {
        best[next] = whole
        before[next] = arc
        starts.delete(next)
        heap.push(next, whole)
      }
    }
  }
  if (!end) return null
  if (end.from === null) return [{ arc: end.arc, start: starts.get(end.arc) ?? 0, end: goals.get(end.arc)!.at }]
  const pieces: Piece[] = [{ arc: end.arc, start: 0, end: goals.get(end.arc)!.at }]
  for (let arc = end.from; arc !== -1; arc = before[arc]!) pieces.unshift({ arc, start: starts.get(arc) ?? 0, end: 1 })
  return pieces
}

const walkers = new WeakMap<Network, Arc[][]>()
/** Arcs from a node when one-way signs do not count. */
function everyArc(network: Network, node: number): Arc[] {
  let all = walkers.get(network)
  if (!all) {
    all = network.nodes.map(() => [])
    for (const [i, r] of network.roads.entries()) {
      all[r.from]!.push(i * 2)
      all[r.to]!.push(i * 2 + 1)
    }
    walkers.set(network, all)
  }
  return all[node]!
}

/** The points of a piece, in the direction of travel. */
export function pathOf(network: Network, { arc, start, end }: Piece): LatLng[] {
  const road = network.roads[roadOf(arc)]!
  const path = backwards(arc) ? [...road.path].reverse() : road.path
  if (start <= 0 && end >= 1) return path
  const lengths = path.slice(1).map((p, i) => Math.hypot((p[1] - path[i]![1]) * flat, p[0] - path[i]![0]))
  const whole = lengths.reduce((a, b) => a + b, 0)
  const spot = (share: number): { index: number; point: LatLng } => {
    let left = Math.min(1, Math.max(0, share)) * whole
    for (const [i, length] of lengths.entries()) {
      if (left <= length || i === lengths.length - 1) {
        const t = length ? Math.min(1, left / length) : 0
        const [a, b] = [path[i]!, path[i + 1]!]
        return { index: i, point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
      }
      left -= length
    }
    return { index: 0, point: path[0]! }
  }
  const [a, b] = [spot(start), spot(end)]
  return [a.point, ...path.slice(a.index + 1, b.index + 1), b.point]
}
