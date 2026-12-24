import { distance, KARACHI_CENTRE, toPixels, type LatLng } from './geo'
import type { Network, RoadClass } from './network'

/**
 * How a signal spreads through the city: along its streets, not in a circle. The landing page draws
 * Karachi's roads as veins and sends a pulse through them from wherever a problem is open.
 */

/** Everything is drawn in the pixels of this map zoom, counted from the middle of Karachi, then scaled to the screen. */
export const VEIN_ZOOM = 12
const middle = toPixels(KARACHI_CENTRE, VEIN_ZOOM)
export const veinPoint = (at: LatLng): [number, number] => {
  const [x, y] = toPixels(at, VEIN_ZOOM)
  return [x - middle[0], y - middle[1]]
}

/** Roads cut into straight pieces, ready to draw. */
export interface Veins {
  count: number
  /** x1, y1, x2, y2 for each piece. */
  lines: Float32Array
  /** The road each piece belongs to. */
  road: Uint32Array
  /** Kilometres from the start of its road, at both ends of each piece. */
  along: Float32Array
  /** 0 for a side road, 1 for a main road, 2 for a highway. */
  weight: Uint8Array
}

const weights: Record<RoadClass, number> = { motorway: 2, trunk: 2, primary: 1, secondary: 1, tertiary: 0, link: 0 }

export function veinsOf(network: Pick<Network, 'roads'>): Veins {
  const count = network.roads.reduce((n, r) => n + r.path.length - 1, 0)
  const veins: Veins = { count, lines: new Float32Array(count * 4), road: new Uint32Array(count), along: new Float32Array(count * 2), weight: new Uint8Array(count) }
  let i = 0
  network.roads.forEach((r, road) => {
    let km = 0
    let from = veinPoint(r.path[0]!)
    for (let k = 1; k < r.path.length; k++, i++) {
      const to = veinPoint(r.path[k]!)
      veins.lines.set([from[0], from[1], to[0], to[1]], i * 4)
      veins.road[i] = road
      veins.weight[i] = weights[r.cls]
      veins.along[i * 2] = km
      km += distance(r.path[k - 1]!, r.path[k]!) / 1000
      veins.along[i * 2 + 1] = km
      from = to
    }
  })
  return veins
}

/** The junction nearest to a place. */
export function junctionNear({ nodes }: Pick<Network, 'nodes'>, at: LatLng): number {
  let [best, least] = [-1, Infinity]
  nodes.forEach(([lat, lng], i) => {
    const gap = (lat - at[0]) ** 2 + ((lng - at[1]) * 0.907) ** 2
    if (gap < least) [best, least] = [i, gap]
  })
  return best
}

/** The roads that meet at each junction, worked out once for each network. */
const meeting = new WeakMap<object, number[][]>()
function roadsAt({ nodes, roads }: Pick<Network, 'nodes' | 'roads'>): number[][] {
  const known = meeting.get(roads)
  if (known) return known
  const touching: number[][] = nodes.map(() => [])
  roads.forEach((r, i) => {
    touching[r.from]!.push(i)
    touching[r.to]!.push(i)
  })
  meeting.set(roads, touching)
  return touching
}

/** Kilometres by road from one junction to every other. Infinity where no road leads. A pulse ignores one-way streets. */
export function spread(network: Pick<Network, 'nodes' | 'roads'>, start: number): Float32Array {
  const { nodes, roads } = network
  const km = new Float32Array(nodes.length).fill(Infinity)
  if (start < 0) return km
  const touching = roadsAt(network)
  // A heap of junctions, nearest first. Old entries are skipped when they come up.
  const heap: [number, number][] = [[0, start]]
  km[start] = 0
  const swap = (a: number, b: number) => ([heap[a], heap[b]] = [heap[b]!, heap[a]!])
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1
    for (let up = (i - 1) >> 1; i > 0 && heap[up]![0] > heap[i]![0]; i = up, up = (i - 1) >> 1) swap(i, up)
  }
  const pop = () => {
    const top = heap[0]!
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ;) {
        const [left, right] = [2 * i + 1, 2 * i + 2]
        let least = i
        if (left < heap.length && heap[left]![0] < heap[least]![0]) least = left
        if (right < heap.length && heap[right]![0] < heap[least]![0]) least = right
        if (least === i) break
        swap(i, least)
        i = least
      }
    }
    return top
  }
  while (heap.length) {
    const [far, node] = pop()
    if (far > km[node]! + 1e-4) continue
    for (const i of touching[node]!) {
      const r = roads[i]!
      const next = r.from === node ? r.to : r.from
      const there = km[node]! + r.km
      if (there + 1e-4 < km[next]!) {
        km[next] = there
        push([there, next])
      }
    }
  }
  return km
}

/** When a pulse reaches each piece of road. */
export interface Arrivals {
  /** Pieces in the order the pulse reaches them. */
  order: Uint32Array
  /** The kilometre at which each piece in `order` is reached. Always rising. */
  at: Float32Array
}

/** A pulse enters a road from whichever end it reaches first, or from both and meets itself in the middle. */
export function arrivals(network: Pick<Network, 'roads'>, veins: Veins, km: Float32Array): Arrivals {
  const reached = new Float32Array(veins.count)
  for (let i = 0; i < veins.count; i++) {
    const r = network.roads[veins.road[i]!]!
    const [near, far] = [veins.along[i * 2]!, veins.along[i * 2 + 1]!]
    reached[i] = Math.min(km[r.from]! + near, km[r.to]! + Math.max(0, r.km - far))
  }
  const order = Uint32Array.from({ length: veins.count }, (_, i) => i).filter((i) => Number.isFinite(reached[i]!)).sort((a, b) => reached[a]! - reached[b]!)
  return { order, at: Float32Array.from(order, (i) => reached[i]!) }
}

/** The first place in a rising list that is at least `value`. */
export function firstAt(rising: Float32Array, value: number): number {
  let [low, high] = [0, rising.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (rising[middle]! < value) low = middle + 1
    else high = middle
  }
  return low
}
