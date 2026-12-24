import type { LatLng } from '@/domain/geo'
import { buildNetwork, lengthOf, roadClasses, type Network, type Road } from '@/domain/network'
import { roadEdges, roadNames, roadNodes } from '../geo/roads'

/** Reads the numbers packed by scripts/build-roads.mjs: Google's polyline format, five bits to a character. */
function reader(text: string) {
  let i = 0
  const number = () => {
    let [value, shift, part] = [0, 0, 0]
    do {
      part = text.charCodeAt(i++) - 63
      value |= (part & 31) << shift
      shift += 5
    } while (part >= 32)
    return value & 1 ? ~(value >> 1) : value >> 1
  }
  return { number, more: () => i < text.length }
}

let opened: Network | null = null

/** Karachi's main roads, ready to search. Unpacked once. */
export function openRoads(): Network {
  if (opened) return opened
  const nodes: LatLng[] = []
  const points = reader(roadNodes)
  for (let [lat, lng] = [0, 0]; points.more();) nodes.push([(lat += points.number()) / 1e5, (lng += points.number()) / 1e5])
  const names = roadNames.split('|')
  const roads: Road[] = []
  const edges = reader(roadEdges)
  while (edges.more()) {
    const from = edges.number()
    const to = from + edges.number()
    const flags = edges.number()
    const name = names[edges.number()]!
    const middle = edges.number()
    const path: LatLng[] = [nodes[from]!]
    let [lat, lng] = nodes[from]!.map((n) => Math.round(n * 1e5)) as [number, number]
    for (let k = 0; k < middle; k++) path.push([(lat += edges.number()) / 1e5, (lng += edges.number()) / 1e5])
    path.push(nodes[to]!)
    roads.push({ from, to, path, name, km: lengthOf(path) / 1000, cls: roadClasses[flags & 7]!, both: (flags & 8) > 0, high: (flags & 16) > 0, carsOnly: (flags & 32) > 0 })
  }
  return (opened = buildNetwork(nodes, roads))
}
