import type { Map as LeafletMap } from 'leaflet'
import { MapPin, Minus, Plus, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { distance, KARACHI_CENTRE, type LatLng } from '@/domain/geo'
import { cn } from '@/lib/cn'
import { IconButton } from '../ui/Button'
import { openCityMap, still } from './openCityMap'

interface PinMapProps {
  position: LatLng | null
  /** Where to look when no position is set yet. */
  fallback?: LatLng
  /** Leave out for a map that only shows a place. */
  onMove?: (position: LatLng) => void
  label: string
  className?: string
}

/**
 * The pin stays in the middle and the map moves under it. That works with a thumb, a mouse and
 * the arrow keys alike, and the finger never covers the spot being chosen.
 */
export default function PinMap({ position, fallback = KARACHI_CENTRE, onMove, label, className }: PinMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const moved = useRef(onMove)
  const [lifted, setLifted] = useState(false)
  const [offline, setOffline] = useState(false)
  const editable = Boolean(onMove)

  useEffect(() => {
    moved.current = onMove
  })

  useEffect(() => {
    if (!box.current) return
    const { map: instance, close } = openCityMap(box.current, {
      center: position ?? fallback,
      zoom: position ? 16 : 13,
      keyboard: editable,
      dragging: editable,
      // Zooming keeps the pin on its spot instead of drifting toward the pointer.
      scrollWheelZoom: false,
      doubleClickZoom: editable && 'center',
      touchZoom: editable && 'center',
      boxZoom: false,
    }, setOffline)
    instance.on('movestart', () => setLifted(true))
    instance.on('moveend', () => setLifted(false))
    // Only a person's own movement chooses a place. Moves made by code are already known.
    const report = () => {
      const { lat, lng } = instance.getCenter()
      moved.current?.([lat, lng])
    }
    instance.on('dragend', () => instance.once('moveend', report))
    // Tapping a spot brings it under the pin.
    if (editable) instance.on('click', ({ latlng }) => moved.current?.([latlng.lat, latlng.lng]))
    instance.on('keydown', (e) => /^Arrow/.test(e.originalEvent.key) && instance.once('moveend', report))
    map.current = instance
    return () => {
      close()
      map.current = null
    }
    // The map is created once. Later positions are followed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable])

  const [lat, lng] = position ?? []
  useEffect(() => {
    if (!map.current || lat === undefined || lng === undefined) return
    const { lat: atLat, lng: atLng } = map.current.getCenter()
    if (distance([atLat, atLng], [lat, lng]) < 2) return
    map.current.setView([lat, lng], Math.max(16, map.current.getZoom()), { animate: !still(), duration: 0.6 })
  }, [lat, lng])

  return (
    <div className={cn('relative isolate overflow-hidden rounded-md border border-line', className)}>
      <div ref={box} role={editable ? 'application' : 'img'} aria-label={label} className="size-full focus-visible:-outline-offset-3" />
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 z-[500] -translate-x-1/2 -translate-y-full">
        <MapPin size={44} strokeWidth={1.5} className={cn('drop-shadow-md transition-[transform,fill,color] duration-200 ease-out', position ? 'fill-primary text-on-primary' : 'fill-surface text-ink-2 opacity-80', lifted && editable && '-translate-y-2.5')} />
      </span>
      <span aria-hidden className={cn('pointer-events-none absolute top-1/2 left-1/2 z-[499] h-1.5 w-3.5 -translate-1/2 rounded-full bg-scrim/45 transition-[scale,opacity] duration-200', lifted && editable && 'scale-75 opacity-60')} />
      {editable && (
        <div className="absolute top-3 right-3 z-[500] grid gap-1.5">
          <IconButton icon={Plus} label="Zoom in" variant="secondary" onClick={() => map.current?.zoomIn()} />
          <IconButton icon={Minus} label="Zoom out" variant="secondary" onClick={() => map.current?.zoomOut()} />
        </div>
      )}
      {editable && !position && !offline && <p className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-sm bg-surface px-2.5 py-1.5 text-small font-semibold shadow-float">Drag or tap to place the pin</p>}
      {offline && (
        <p role="status" className="absolute inset-x-3 top-3 z-[500] mr-14 flex items-start gap-2 rounded-md bg-surface p-3 text-small text-ink-2 shadow-float">
          <WifiOff size={17} aria-hidden className="mt-0.5 shrink-0" />
          {editable ? 'The street map did not load. Choose the area and write a landmark below. That is enough.' : 'The street map did not load.'}
        </p>
      )}
    </div>
  )
}
