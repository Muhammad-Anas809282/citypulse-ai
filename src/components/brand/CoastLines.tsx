import { cn } from '@/lib/cn'

const WIDTH = 900
const LINES = 15

/** Tide lines that rise into a heartbeat, a nod to the Arabian Sea at Karachi's edge. */
function tidePath(index: number) {
  const y0 = 90 + index * 26
  const lift = 118 * Math.exp(-(((index - 7) / 4.2) ** 2))
  let d = ''
  for (let x = 0; x <= WIDTH; x += 10) {
    const swell = Math.sin(x / 88 + index * 0.45) * 5
    const peak = Math.exp(-(((x - 560) / 46) ** 2)) - 0.55 * Math.exp(-(((x - 648) / 34) ** 2)) - 0.3 * Math.exp(-(((x - 486) / 26) ** 2))
    d += `${x === 0 ? 'M' : 'L'}${x} ${(y0 + swell - lift * peak).toFixed(1)}`
  }
  return d
}

const paths = Array.from({ length: LINES }, (_, i) => tidePath(i))

export function CoastLines({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} 520`} preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden className={cn('pointer-events-none', className)}>
      {paths.map((d, i) => (
        <path key={i} data-part="tide" d={d} pathLength={1} stroke={i === 7 ? '#6fd0e3' : '#2a6574'} strokeWidth={i === 7 ? 2.5 : 1.25} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}
