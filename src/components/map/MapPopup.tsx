import { popup as createPopup, type Popup } from 'leaflet'
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { LatLng } from '@/domain/geo'
import { IconButton } from '../ui/Button'
import { coverOf, COVERED, isMoving, still } from './openCityMap'
import { useCityMap } from './CityMap'

const WIDTH = 304
const MARGIN = 12
/** Room at the top for controls that float over the map. Short maps, as on phones, cannot spare it. */
const topRoom = (height: number) => (height > 520 ? 68 : MARGIN)

interface MapPopupProps {
  at: LatLng
  label: string
  onClose: () => void
  /** Pixels between the point and the popup, so the marker stays visible. */
  lift?: number
  children: ReactNode
}

/** Details that stay attached to a place while the map moves. Focus moves in, and goes back on close. */
export function MapPopup({ at, label, onClose, lift = 20, children }: MapPopupProps) {
  const map = useCityMap()
  const [node] = useState(() => document.createElement('div'))
  const close = useRef(onClose)
  const card = useRef<HTMLElement>(null)
  // Whatever the content, the popup and the marker under it fit on the map together.
  const room = () => { const seen = map.getSize().y - coverOf(map); return Math.max(180, seen - topRoom(seen) - lift - 40) }
  const [maxHeight, setMaxHeight] = useState(room)
  // Read while drawing, because the marker that was pressed may be redrawn before effects run.
  const [opener] = useState(() => (document.activeElement === document.body || document.activeElement?.id === 'main' ? null : document.activeElement))
  const [lat, lng] = at

  useEffect(() => {
    close.current = onClose
  })

  useLayoutEffect(() => {
    const width = Math.min(WIDTH, map.getSize().x - 2 * MARGIN)
    const made: Popup = createPopup({ closeButton: false, autoClose: false, closeOnClick: false, closeOnEscapeKey: false, autoPan: false, minWidth: width, maxWidth: width, offset: [0, -lift + 7], className: 'map-popup' })
      .setLatLng([lat, lng])
      .setContent(node)
      .openOn(map)

    /** Slides the map just far enough to show the whole popup. Waits for a camera move to finish first. */
    const settle = () => {
      const box = made.getElement()?.getBoundingClientRect()
      if (!box?.height) return
      const frame = map.getContainer().getBoundingClientRect()
      const seen = frame.height - coverOf(map)
      const top = frame.top + topRoom(seen)
      const x = box.left < frame.left + MARGIN ? box.left - frame.left - MARGIN : Math.max(0, box.right - frame.right + MARGIN)
      const y = box.top < top ? box.top - top : Math.max(0, box.bottom - (frame.top + seen) + MARGIN)
      if (Math.abs(x) > 1 || Math.abs(y) > 1) map.panBy([x, y], { animate: !still(), duration: 0.3 })
    }
    // A flight that starts together with the popup would undo this, so it waits for the landing.
    const frame = requestAnimationFrame(() => {
      if (isMoving(map)) map.once('moveend', settle)
      else settle()
    })
    // A sheet that steps aside leaves more room, and one that rises takes some.
    let later = 0
    const refit = () => {
      setMaxHeight(room())
      clearTimeout(later)
      later = window.setTimeout(() => (isMoving(map) ? map.once('moveend', settle) : settle()), 60)
    }
    map.on(COVERED, refit)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(later)
      map.off(COVERED, refit)
      map.off('moveend', settle)
      made.remove()
    }
  }, [map, node, lat, lng, lift])

  const leave = () => {
    close.current()
    // The marker may have joined a group since. The map itself is the next best place.
    if (opener instanceof HTMLElement) (opener.isConnected ? opener : map.getContainer()).focus({ preventScroll: true })
  }

  useEffect(() => {
    // On a fresh page nothing was pressed, so focus stays at the top.
    if (opener) card.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) leave()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return createPortal(
    <section ref={card} tabIndex={-1} aria-label={label} className="relative outline-none">
      <div style={{ maxHeight }} className="overflow-y-auto overscroll-contain">{children}</div>
      <IconButton icon={X} label="Close" size="sm" variant="secondary" onClick={leave} className="absolute top-2 right-2" />
    </section>,
    node,
  )
}
