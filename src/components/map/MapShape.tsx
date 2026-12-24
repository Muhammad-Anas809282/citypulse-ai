import { polygon, polyline, type Path } from 'leaflet'
import { useEffect, useRef } from 'react'
import type { LatLng } from '@/domain/geo'
import { useCityMap } from './CityMap'

interface MapShapeProps {
  points: LatLng[]
  /** A closed area, or an open line. */
  kind: 'area' | 'line'
  /** Colours and widths come from CSS, so a theme change needs no redraw. */
  className: string
  onPress?: () => void
  /** Shapes sent back are drawn first, so smaller things stay pressable. */
  behind?: boolean
}

/** An area or a line on the map. Every shape needs a marker or list row that opens the same thing by keyboard. */
export function MapShape({ points, kind, className, onPress, behind }: MapShapeProps) {
  const map = useCityMap()
  const shape = useRef<Path | null>(null)
  const press = useRef(onPress)
  const pressable = Boolean(onPress)
  const wanted = useRef(className)

  useEffect(() => {
    press.current = onPress
  })

  useEffect(() => {
    const options = { interactive: pressable, bubblingMouseEvents: false, className: `map-shape ${wanted.current}`, weight: 1, smoothFactor: 0.8 }
    const made = kind === 'area' ? polygon(points, options) : polyline(points, options)
    if (pressable) made.on('click', () => press.current?.())
    made.addTo(map)
    if (behind) made.bringToBack()
    shape.current = made
    return () => {
      made.remove()
      shape.current = null
    }
  }, [map, points, kind, pressable, behind])

  useEffect(() => {
    const element = shape.current?.getElement()
    if (element) for (const name of wanted.current.split(' ')) element.classList.remove(name)
    if (element) element.classList.add(...className.split(' ').filter(Boolean))
    wanted.current = className
  }, [className])

  return null
}
