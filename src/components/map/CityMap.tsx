import { latLngBounds, type Map as LeafletMap } from 'leaflet'
import { WifiOff } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { LatLng } from '@/domain/geo'
import { cn } from '@/lib/cn'
import { coverOf, LOOKED, openCityMap, still } from './openCityMap'

const MapContext = createContext<LeafletMap | null>(null)

/** The Leaflet map around this component. */
export function useCityMap(): LeafletMap {
  const map = useContext(MapContext)
  if (!map) throw new Error('Map layers belong inside <CityMap>')
  return map
}

/** The zoom level, updated once a zoom has settled. */
export function useZoom(): number {
  const map = useCityMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useEffect(() => {
    const update = () => setZoom(map.getZoom())
    map.on('zoomend', update)
    return () => {
      map.off('zoomend', update)
    }
  }, [map])
  return zoom
}

/** Moves the camera so every point is in view. One point is shown at street level. `top` and `right` leave room for controls on those sides. */
export function lookAt(map: LeafletMap, points: LatLng[], { closest = 15, animate = true, top = 56, right = 56 } = {}) {
  if (!points.length) return
  const move = { animate: animate && !still(), duration: 0.8 }
  map.fire(LOOKED)
  const cover = coverOf(map)
  if (points.length === 1) {
    const zoom = Math.max(map.getZoom(), closest)
    // The middle of what can be seen, not of what a sheet partly hides.
    map.flyTo(cover ? map.unproject(map.project(points[0]!, zoom).add([0, cover / 2]), zoom) : points[0]!, zoom, move)
  } else {
    // A short map cannot spare its usual margins as well.
    const tight = map.getSize().y - cover < 420
    map.flyToBounds(latLngBounds(points), { ...move, paddingTopLeft: [tight ? 28 : 56, Math.min(top, tight ? 64 : top)], paddingBottomRight: [Math.min(right, tight ? 64 : right), cover + (tight ? 24 : 56)], maxZoom: closest })
  }
}

interface CityMapProps {
  label: string
  /** Where to look first. Later moves go through `lookAt`. */
  start: { points: LatLng[] } | { centre: LatLng; zoom: number }
  onReady?: (map: LeafletMap) => void
  /** Pressing empty ground. */
  onPressEmpty?: () => void
  className?: string
  /** Layers. */
  children?: ReactNode
  /** Controls that float over the map. */
  controls?: ReactNode
}

/**
 * A map that layers can be composed into:
 * `<CityMap><AreaShape /><MapMarker /></CityMap>`. Streets are toned down so the data stands out.
 */
export function CityMap({ label, start, onReady, onPressEmpty, className, children, controls }: CityMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<LeafletMap | null>(null)
  const [offline, setOffline] = useState(false)
  const latest = useRef({ start, onReady, onPressEmpty })
  useEffect(() => {
    latest.current = { start, onReady, onPressEmpty }
  })

  useEffect(() => {
    if (!box.current) return
    const { start: first } = latest.current
    const { map: instance, close } = openCityMap(box.current, {
      // Beside a panel the wheel zooms. Stacked above one, it scrolls the page.
      scrollWheelZoom: window.matchMedia('(min-width: 64rem)').matches,
      zoomSnap: 0.5,
      zoomAnimation: !still(),
      markerZoomAnimation: !still(),
    }, setOffline)
    if ('points' in first) instance.fitBounds(latLngBounds(first.points), { padding: [28, 28] })
    else instance.setView(first.centre, first.zoom)
    instance.on('click', () => latest.current.onPressEmpty?.())
    setMap(instance)
    latest.current.onReady?.(instance)
    return () => {
      setMap(null)
      close()
    }
  }, [])

  return (
    <div className={cn('relative isolate overflow-hidden', className)}>
      <div ref={box} role="application" aria-label={label} className="map-quiet size-full focus-visible:-outline-offset-3" />
      {map && <MapContext.Provider value={map}>{children}{controls}</MapContext.Provider>}
      {offline && (
        <p role="status" className="absolute top-1/2 left-1/2 z-[500] flex w-72 -translate-1/2 items-start gap-2 rounded-md bg-surface p-3 text-small text-ink-2 shadow-float">
          <WifiOff size={17} aria-hidden className="mt-0.5 shrink-0" />
          The street map did not load. Reports and layers still work.
        </p>
      )}
    </div>
  )
}
