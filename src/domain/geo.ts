/** Distances and places. A MongoDB `$near` query can replace the loops without changing callers. */

/** Latitude, then longitude. */
export type LatLng = [number, number]

export interface Landmark {
  name: string
  area: string
  position: LatLng
}

export const KARACHI_CENTRE: LatLng = [24.8934, 67.0683]
/** South-west and north-east corners of the area the platform serves. */
export const KARACHI_BOUNDS: [LatLng, LatLng] = [[24.74, 66.86], [25.1, 67.36]]

const rad = (deg: number) => (deg * Math.PI) / 180

/** Great-circle distance in metres. */
export function distance([lat1, lng1]: LatLng, [lat2, lng2]: LatLng): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(a))
}

/** "90 m", "1.4 km". Rounded, because a phone's position is never exact. */
export const formatDistance = (metres: number) => (metres < 1000 ? `${Math.max(10, Math.round(metres / 10) * 10)} m` : `${(metres / 1000).toFixed(1)} km`)

export const inKarachi = ([lat, lng]: LatLng) => {
  const [[south, west], [north, east]] = KARACHI_BOUNDS
  return lat >= south && lat <= north && lng >= west && lng <= east
}

export function nearest<T extends { position: LatLng }>(items: T[], to: LatLng): { item: T; metres: number } | null {
  let best: { item: T; metres: number } | null = null
  for (const item of items) {
    const metres = distance(item.position, to)
    if (!best || metres < best.metres) best = { item, metres }
  }
  return best
}

/** Ray casting. `ring` need not repeat its first point. MongoDB's `$geoIntersects` answers the same question. */
export function inPolygon([lat, lng]: LatLng, ring: LatLng[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lat1, lng1] = ring[i]!
    const [lat2, lng2] = ring[j]!
    if (lat1 > lat !== lat2 > lat && lng < ((lng2 - lng1) * (lat - lat1)) / (lat2 - lat1) + lng1) inside = !inside
  }
  return inside
}

/** Web Mercator pixels at a zoom level, the way every web map draws them. */
export function toPixels([lat, lng]: LatLng, zoom: number): [number, number] {
  const size = 256 * 2 ** zoom
  const sin = Math.sin(rad(lat))
  return [((lng + 180) / 360) * size, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size]
}

export const middleOf = (points: LatLng[]): LatLng => {
  const sum = points.reduce<LatLng>(([a, b], [lat, lng]) => [a + lat, b + lng], [0, 0])
  return [sum[0] / points.length, sum[1] / points.length]
}

/** Shortest distance from a point to a line, in metres. Flat-earth maths, fine across one city. */
export function distanceToLine(point: LatLng, line: LatLng[]): number {
  const scale = Math.cos(rad(point[0]))
  const flat = ([lat, lng]: LatLng): [number, number] => [(lng - point[1]) * scale * 111_195, (lat - point[0]) * 111_195]
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = flat(line[i - 1]!)
    const [x2, y2] = flat(line[i]!)
    const [dx, dy] = [x2 - x1, y2 - y1]
    const along = Math.min(1, Math.max(0, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x1 + along * dx, y1 + along * dy))
  }
  return best
}
