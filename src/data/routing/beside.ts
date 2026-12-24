import type { LatLng } from '@/domain/geo'
import { joints, pathOf, roadOf, type RoadClass } from '@/domain/network'
import { openRoads } from './network'

const main: RoadClass[] = ['trunk', 'primary', 'secondary']
/** Further than this, work at a place does not block the road. */
const BESIDE = 160
/** Long enough to see on the map and to steer traffic away, in kilometres. */
const LONG_ENOUGH = 0.35

export interface RoadBeside {
  name: string
  path: LatLng[]
}

/** The main road next to a place, or null when only lanes pass it. Uses the same roads as the route planner. */
export function roadBeside(position: LatLng): RoadBeside | null {
  const network = openRoads()
  const [spot] = joints(network, position, (road) => main.includes(network.roads[road]!.cls))
  if (!spot || spot.metres > BESIDE) return null
  const own = network.roads[spot.road]!
  let path = own.path
  let km = own.km
  const used = new Set([spot.road])
  // Short pieces between two junctions are joined to the next ones of the same name.
  for (let node = own.to; km < LONG_ENOUGH;) {
    const arc = network.leaving[node]?.find((a) => !used.has(roadOf(a)) && network.roads[roadOf(a)]!.name === own.name && main.includes(network.roads[roadOf(a)]!.cls))
    if (arc === undefined) break
    const next = network.roads[roadOf(arc)]!
    used.add(roadOf(arc))
    path = [...path, ...pathOf(network, { arc, start: 0, end: 1 }).slice(1)]
    km += next.km
    node = next.from === node ? next.to : next.from
  }
  return { name: own.name || 'the main road', path }
}
