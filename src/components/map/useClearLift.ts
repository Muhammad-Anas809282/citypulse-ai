import type { LatLng } from '@/domain/geo'
import { useCityMap, useZoom } from './CityMap'

/** Where a label may sit, in pixels above its middle, best first. */
const shifts = [0, 40, -40, 74, -74, 108]

/**
 * Keeps a label off other markers. Returns how far to lift one of this size so that it clears every
 * place in `busy`, moving it as little as possible.
 */
export function useClearLift(busy: LatLng[]) {
  const map = useCityMap()
  const zoom = useZoom()
  const taken = busy.map((p) => map.project(p, zoom))
  return (at: LatLng, width: number, height: number) => {
    const middle = map.project(at, zoom)
    return shifts.find((lift) => !taken.some((t) => Math.abs(t.x - middle.x) < width / 2 + 22 && Math.abs(t.y - (middle.y - lift)) < height / 2 + 21)) ?? 0
  }
}
