import { DomUtil } from 'leaflet'
import { useEffect } from 'react'
import type { LatLng } from '@/domain/geo'
import { useTheme } from '@/store/theme'
import { useCityMap } from './CityMap'

export interface HeatPoint {
  at: LatLng
  /** 0 to 1. */
  heat: number
}

const RADIUS = 62
/** Extra canvas on every side, so a short drag never shows an edge. */
const PAD = 0.3
const stops = [['--heat-1', 0], ['--heat-1', 0.25], ['--heat-2', 0.6], ['--heat-3', 1]] as const

/** 256 colours, from some to a lot, read from the theme. */
function palette(): Uint8ClampedArray {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 1
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  const theme = getComputedStyle(document.documentElement)
  const ramp = pen.createLinearGradient(0, 0, 256, 0)
  for (const [token, at] of stops) ramp.addColorStop(at, theme.getPropertyValue(token))
  pen.fillStyle = ramp
  pen.fillRect(0, 0, 256, 1)
  return pen.getImageData(0, 0, 256, 1).data
}

/** Where reports gather. Overlapping warmth adds up. Show a HeatKey beside it. */
export function HeatLayer({ points }: { points: HeatPoint[] }) {
  const map = useCityMap()
  const theme = useTheme((s) => s.resolved)

  useEffect(() => {
    const canvas = DomUtil.create('canvas', 'leaflet-zoom-hide pointer-events-none', map.getPane('overlayPane'))
    canvas.setAttribute('aria-hidden', 'true')
    const colours = palette()
    const draw = () => {
      const size = map.getSize()
      const pad = size.multiplyBy(PAD).round()
      const [width, height] = [size.x + 2 * pad.x, size.y + 2 * pad.y]
      // Half resolution: the picture is a blur, so nobody can tell, and it draws four times faster.
      canvas.width = Math.ceil(width / 2)
      canvas.height = Math.ceil(height / 2)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      DomUtil.setPosition(canvas, map.containerPointToLayerPoint([-pad.x, -pad.y]))
      const pen = canvas.getContext('2d', { willReadFrequently: true })
      if (!pen || !points.length || !canvas.width || !canvas.height) return
      pen.scale(0.5, 0.5)
      const radius = RADIUS * Math.min(1.6, Math.max(0.8, 1 + (map.getZoom() - 12) * 0.15))
      for (const { at, heat } of points) {
        const { x, y } = map.latLngToContainerPoint(at).add(pad)
        const glow = pen.createRadialGradient(x, y, 0, x, y, radius)
        glow.addColorStop(0, `rgb(0 0 0 / ${0.72 * heat})`)
        glow.addColorStop(0.45, `rgb(0 0 0 / ${0.34 * heat})`)
        glow.addColorStop(1, 'rgb(0 0 0 / 0)')
        pen.fillStyle = glow
        pen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
      }
      const image = pen.getImageData(0, 0, canvas.width, canvas.height)
      for (let i = 0; i < image.data.length; i += 4) {
        const heat = image.data[i + 3]!
        if (!heat) continue
        image.data.set(colours.subarray(heat * 4, heat * 4 + 3), i)
        image.data[i + 3] = Math.min(200, heat * 1.5)
      }
      pen.putImageData(image, 0, 0)
    }
    draw()
    map.on('moveend resize', draw)
    return () => {
      map.off('moveend resize', draw)
      canvas.remove()
    }
    // `theme` is a dependency because the palette is read from the page.
  }, [map, points, theme])

  return null
}
