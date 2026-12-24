import './map.css'
import { map as createMap, tileLayer, type Map as LeafletMap, type MapOptions } from 'leaflet'
import { KARACHI_BOUNDS } from '@/domain/geo'

/** True for people who asked their device for less motion. */
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const moving = new WeakSet<LeafletMap>()
/** True while the camera is on its way somewhere. */
export const isMoving = (map: LeafletMap) => moving.has(map)

const covers = new WeakMap<LeafletMap, number>()
/** Pixels at the bottom of a map that a sheet hides. */
export const coverOf = (map: LeafletMap) => covers.get(map) ?? 0
const MIN_ZOOM = 11
/** Pixels to a degree of latitude at the zoom below that, near Karachi. */
const PIXELS_A_DEGREE = 800
/** Fired on a map when a different part of it is hidden. */
export const COVERED = 'citypulse:covered'
/** Tells a map how much of it is hidden. The camera and popups read it, and CSS reads `--cover` for buttons and the credit. */
export function setCover(map: LeafletMap, pixels: number) {
  if (covers.get(map) === pixels) return
  covers.set(map, pixels)
  map.getContainer().parentElement?.style.setProperty('--cover', `${pixels}px`)
  // The south of the city must be able to rise above the sheet, and a whole trip must fit in what is left.
  const [[south, west], [north, east]] = KARACHI_BOUNDS
  map.setMinZoom(pixels ? MIN_ZOOM - 1 : MIN_ZOOM)
  map.setMaxBounds([[south - pixels / PIXELS_A_DEGREE, west], [north, east]])
  map.fire(COVERED)
}
/** Fired on a map when something asks to show a place on it. */
export const LOOKED = 'citypulse:looked'

/**
 * The one place that sets up Leaflet: Karachi's bounds, OpenStreetMap streets, their credit, and a
 * signal when no street image arrives. Returns the map and a function that removes it.
 */
export function openCityMap(box: HTMLElement, options: MapOptions, onOffline: (offline: boolean) => void): { map: LeafletMap; close: () => void } {
  const map = createMap(box, { minZoom: MIN_ZOOM, maxZoom: 18, maxBounds: KARACHI_BOUNDS, zoomControl: false, ...options })
  map.on('movestart', () => moving.add(map)).on('moveend', () => moving.delete(map))
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>')
  // One missing tile is normal. None at all, or several in a row, means the connection is gone.
  let loaded = 0
  let missed = 0
  tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' })
    .on('tileload', () => { loaded++; missed = 0; onOffline(false) })
    .on('tileerror', () => { missed++; if (loaded === 0 || missed >= 4) onOffline(true) })
    .addTo(map)
  const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }))
  resize.observe(box)
  return {
    map,
    close: () => {
      resize.disconnect()
      map.remove()
    },
  }
}
