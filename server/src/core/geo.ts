import { inKarachi, type LatLng } from '@/domain/geo'

/**
 * The website says latitude first. GeoJSON and MongoDB say longitude first. Everything crosses here and
 * nowhere else, because the two are easy to swap and nothing complains.
 */
export interface Point { type: 'Point'; coordinates: [lng: number, lat: number] }
export interface Area { type: 'Polygon'; coordinates: [lng: number, lat: number][][] }

export const toPoint = ([lat, lng]: LatLng): Point => ({ type: 'Point', coordinates: [lng, lat] })
export const fromPoint = ({ coordinates: [lng, lat] }: Point): LatLng => [lat, lng]
/** A border as a closed ring. Ours leave out the last point, GeoJSON repeats the first one. */
export function toArea(ring: LatLng[]): Area {
  const points = ring.map(([lat, lng]): [number, number] => [lng, lat])
  const [first] = points
  const last = points.at(-1)
  return { type: 'Polygon', coordinates: [first && last && (first[0] !== last[0] || first[1] !== last[1]) ? [...points, first] : points] }
}
export { inKarachi }
