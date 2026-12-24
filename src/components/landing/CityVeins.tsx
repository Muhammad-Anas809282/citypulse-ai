import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { distance, type LatLng } from '@/domain/geo'
import type { Network } from '@/domain/network'
import { arrivals, firstAt, junctionNear, spread, veinPoint, veinsOf, type Arrivals, type Veins } from '@/domain/ripple'
import type { Severity } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useOnScreen } from './parts'

interface City {
  network: Network
  veins: Veins
}
let city: Promise<City> | null = null
const loadCity = () => (city ??= import('@/data/routing/network').then(({ openRoads }) => {
  const network = openRoads()
  return { network, veins: veinsOf(network) }
}))

/** How the city sits in its box: a scale, and where the middle of Karachi goes. */
export interface Camera {
  scale: number
  x: number
  y: number
}
export type Project = (at: LatLng) => [number, number]
export interface Spot {
  id: string
  at: LatLng
  level: Severity
}

/** Kilometres a second. A crossing takes about six. */
const SPEED = 6.4
/** Length of the lit stretch behind the front, and how far the second beat follows. */
const [TAIL, SECOND] = [3.4, 2.9]
const REACH = 33
const SHADES = 7
/** Highways, main roads, side roads. */
const WIDTHS = [0.75, 1.25, 2]
/** Enough for a sharp picture without asking a small computer for a very large one. */
const MOST_PIXELS = 2_600_000

const none: Spot[] = []

interface CityVeinsProps {
  camera: (width: number, height: number) => Camera
  /** Open reports, drawn as dots. */
  spots?: Spot[]
  /** The report whose pulse is running. Undefined while that is not known yet, null for a city at rest. */
  beat?: Spot | null
  onBeatEnd?: () => void
  still?: boolean
  /** Called whenever places move on the screen, so labels can follow. */
  onProject?: (project: Project) => void
  onPress?: (at: { x: number; y: number }) => void
  className?: string
}

/**
 * Karachi's main roads, drawn as veins. A pulse leaves one open report and runs along the streets,
 * the way news of it would. Decorative: everything it shows is also written beside it.
 */
export function CityVeins({ camera, spots = none, beat, onBeatEnd, still = false, onProject, onPress, className }: CityVeinsProps) {
  const box = useRef<HTMLDivElement>(null)
  const base = useRef<HTMLCanvasElement>(null)
  const top = useRef<HTMLCanvasElement>(null)
  const [data, setData] = useState<City | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const visible = useOnScreen(box)
  /** How far the first pulse has uncovered the city, in kilometres. */
  const uncovered = useRef(0)
  const latest = useRef({ camera, onProject, onBeatEnd })
  useEffect(() => {
    latest.current = { camera, onProject, onBeatEnd }
  })

  useEffect(() => {
    let active = true
    // The words come first. Unpacking the roads takes a moment on a small phone.
    const start = () => void loadCity().then((loaded) => active && setData(loaded))
    const timer = setTimeout(start, 60)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }))
    })
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const { width, height } = size
  const view = width ? camera(width, height) : null
  const [scale, x, y] = view ? [view.scale, view.x, view.y] : [0, 0, 0]

  useEffect(() => {
    if (scale) latest.current.onProject?.((at) => { const [px, py] = veinPoint(at); return [px * scale + x, py * scale + y] })
  }, [scale, x, y])

  const tint = (name: string) => getComputedStyle(box.current!).getPropertyValue(name).trim()
  const ratio = width ? Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST_PIXELS / (width * height))) : 1
  const penOf = (canvas: HTMLCanvasElement) => {
    const pen = canvas.getContext('2d')!
    pen.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y)
    pen.lineCap = 'round'
    return pen
  }
  /** Strokes some pieces of road in one go for each weight. */
  const stroke = (pen: CanvasRenderingContext2D, { lines, weight }: Veins, pieces: Uint32Array, widen: number, colours: string[]) => {
    for (let w = 0; w < 3; w++) {
      pen.beginPath()
      let any = false
      for (const i of pieces) {
        if (weight[i] !== w) continue
        any = true
        const k = i * 4
        pen.moveTo(lines[k]!, lines[k + 1]!)
        pen.lineTo(lines[k + 2]!, lines[k + 3]!)
      }
      if (!any) continue
      pen.strokeStyle = colours[w]!
      pen.lineWidth = (WIDTHS[w]! * widen) / scale
      pen.stroke()
    }
  }

  // The resting city. Redrawn when its box changes; uncovered by the first pulse otherwise.
  useEffect(() => {
    if (!data || !scale) return
    // A city at rest needs no second picture on top.
    for (const canvas of beat === null && !spots.length ? [base.current!] : [base.current!, top.current!]) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
    }
    if (!still && uncovered.current < REACH && beat !== null) {
      uncovered.current = 0
      return
    }
    uncovered.current = REACH
    const all = Uint32Array.from({ length: data.veins.count }, (_, i) => i)
    stroke(penOf(base.current!), data.veins, all, 1, [tint('--vein'), tint('--vein'), tint('--vein-main')])
  }, [data, width, height, scale, x, y, still]) // eslint-disable-line react-hooks/exhaustive-deps

  // One pulse, from the report it belongs to.
  useEffect(() => {
    if (!data || !scale || !top.current || (beat === null && !spots.length)) return
    const { network, veins } = data
    const pen = penOf(top.current)
    const pulse = tint('--pulse')
    const rest = [tint('--vein'), tint('--vein'), tint('--vein-main')]
    const levels = { low: tint('--low'), moderate: tint('--moderate'), high: tint('--high'), critical: tint('--critical') }
    const edge = tint('--harbour')
    const waves: Arrivals | null = !beat ? null : arrivals(network, veins, spread(network, junctionNear(network, beat.at)))
    // Dots answer when the pulse goes by. As the crow flies is close enough for a blink.
    const dots = spots.map((s) => ({ ...s, point: veinPoint(s.at), away: beat ? (distance(beat.at, s.at) / 1000) * 1.28 : Infinity }))

    const clear = () => {
      pen.save()
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, top.current!.width, top.current!.height)
      pen.restore()
    }
    const dot = ([px, py]: [number, number], radius: number, colour: string) => {
      pen.beginPath()
      pen.arc(px, py, radius / scale, 0, 2 * Math.PI)
      pen.fillStyle = colour
      pen.fill()
    }
    const paint = (front: number, seconds: number) => {
      clear()
      if (waves) {
        for (const [behind, strength] of [[0, 1], [SECOND, 0.6]] as const) {
          const head = front - behind
          if (head <= 0) continue
          const fade = strength * Math.max(0, 1 - head / REACH) ** 0.7
          for (let s = 0; s < SHADES; s++) {
            const from = firstAt(waves.at, Math.max(0, head - TAIL + (TAIL * s) / SHADES))
            const to = firstAt(waves.at, head - TAIL + (TAIL * (s + 1)) / SHADES)
            if (to <= from) continue
            const lit = ((s + 1) / SHADES) ** 1.7 * fade
            const pieces = waves.order.subarray(from, to)
            if (s > SHADES - 4) {
              pen.globalAlpha = lit * 0.2
              stroke(pen, veins, pieces, 5, [pulse, pulse, pulse])
            }
            pen.globalAlpha = lit
            stroke(pen, veins, pieces, 1.35, [pulse, pulse, pulse])
          }
        }
        pen.globalAlpha = 1
      }
      for (const d of dots) {
        const own = d.id === beat?.id
        const near = Math.max(0, 1 - Math.abs(front - d.away) / 1.6)
        const radius = own ? 6 : 3.4 + near * 2.6
        if (own) {
          // Two rings, one behind the other, like the beat itself.
          for (const late of [0, 0.42]) {
            const t = ((seconds - late) % 1.9) / 1.9
            if (t < 0) continue
            pen.beginPath()
            pen.arc(d.point[0], d.point[1], (6 + t * 26) / scale, 0, 2 * Math.PI)
            pen.globalAlpha = (1 - t) ** 1.6
            pen.strokeStyle = levels[d.level]
            pen.lineWidth = 2 / scale
            pen.stroke()
          }
          pen.globalAlpha = 1
        }
        dot(d.point, radius + 2.2, edge)
        dot(d.point, radius, levels[d.level])
      }
    }
    if (still || !visible || !beat) {
      // Someone who asked for less motion still sees which streets a report touches first.
      paint(still && beat ? 7 : 0, 0.5)
      return
    }
    let frame = 0
    let last = performance.now()
    let seconds = 0
    const step = (at: number) => {
      // A tab that slept must not jump to the end.
      seconds += Math.min(0.05, (at - last) / 1000)
      last = at
      const front = seconds * SPEED
      if (waves && uncovered.current < REACH && front > uncovered.current) {
        const pieces = waves.order.subarray(firstAt(waves.at, uncovered.current), front >= REACH ? waves.order.length : firstAt(waves.at, front))
        stroke(penOf(base.current!), veins, pieces, 1, rest)
        uncovered.current = front
      }
      paint(front, seconds)
      if (front > REACH + SECOND + TAIL) latest.current.onBeatEnd?.()
      else frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [data, beat, spots, scale, x, y, ratio, still, visible]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={box}
      aria-hidden
      onClick={onPress && ((e) => { const { left, top: above } = box.current!.getBoundingClientRect(); onPress({ x: e.clientX - left, y: e.clientY - above }) })}
      className={cn('overflow-hidden', onPress && 'cursor-pointer', className)}
    >
      <canvas ref={base} className="absolute inset-0 size-full" />
      <canvas ref={top} className="absolute inset-0 size-full" />
    </div>
  )
}
