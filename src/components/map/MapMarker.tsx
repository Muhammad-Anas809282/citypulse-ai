import { divIcon, marker as createMarker, type Marker } from 'leaflet'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { LatLng } from '@/domain/geo'
import { useCityMap } from './CityMap'

interface MapMarkerProps {
  at: LatLng
  /** Read aloud, and shown on hover. */
  label: string
  /** Width and height in pixels. The marker is centred on its point. */
  size: number | [number, number]
  onPress?: () => void
  /** Pixels above its point, so two markers for one place can share it. */
  lift?: number
  /** Higher sits on top. */
  above?: number
  expanded?: boolean
  children: ReactNode
}

const iconOf = (node: HTMLElement, width: number, height: number, lift: number) => divIcon({ html: node, className: 'map-marker', iconSize: [width, height], iconAnchor: [width / 2, height / 2 + lift] })

/** A React element pinned to a place. Works by mouse, touch, Tab and Enter. */
export function MapMarker({ at, label, size, onPress, lift = 0, above = 0, expanded, children }: MapMarkerProps) {
  const map = useCityMap()
  const [node] = useState(() => document.createElement('div'))
  const pin = useRef<Marker | null>(null)
  const press = useRef(onPress)
  const pressable = Boolean(onPress)
  const [width, height] = typeof size === 'number' ? [size, size] : size
  const [lat, lng] = at
  const shape = useRef({ width, height, lift })

  useEffect(() => {
    press.current = onPress
  })

  useLayoutEffect(() => {
    node.className = 'size-full'
    const made = createMarker([lat, lng], {
      icon: iconOf(node, shape.current.width, shape.current.height, shape.current.lift),
      interactive: pressable,
      keyboard: pressable,
      riseOnHover: true,
      riseOffset: 4000,
    })
    if (pressable) made.on('click', () => press.current?.())
    made.addTo(map)
    // Leaflet makes markers focusable but gives Enter and Space nothing to do.
    if (pressable) {
      made.getElement()?.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        e.stopPropagation()
        press.current?.()
      })
    }
    pin.current = made
    return () => {
      // A group that splits apart takes keyboard focus with it. Hand it to the map, where arrows pan.
      if (made.getElement() === document.activeElement) map.getContainer().focus({ preventScroll: true })
      made.remove()
      pin.current = null
    }
  }, [map, node, lat, lng, pressable])

  // A new size keeps the same element, so a marker that grows when chosen does not lose focus.
  useLayoutEffect(() => {
    const now = shape.current
    if (now.width === width && now.height === height && now.lift === lift) return
    shape.current = { width, height, lift }
    pin.current?.setIcon(iconOf(node, width, height, lift))
  }, [node, width, height, lift])

  useLayoutEffect(() => {
    const element = pin.current?.getElement()
    pin.current?.setZIndexOffset(above)
    if (!element) return
    element.setAttribute('aria-label', label)
    element.title = label
    if (expanded === undefined) element.removeAttribute('aria-expanded')
    else element.setAttribute('aria-expanded', String(expanded))
  }, [label, above, expanded, lat, lng, width, height, lift, pressable, map])

  return createPortal(children, node)
}
