import { useId } from 'react'
import { seeded } from '@/lib/random'
import { cn } from '@/lib/cn'

const GROUND = 430
const lamps = Array.from({ length: 8 }, (_, i) => 130 + i * 196)

/** Apartment blocks with a few windows still lit, drawn once from a fixed seed. */
const blocks = (() => {
  const rng = seeded(41)
  const made: { x: number; w: number; h: number; lit: [number, number][] }[] = []
  for (let x = -20; x < 1620;) {
    const [w, h] = [rng.range(64, 118), rng.range(74, 168)]
    const lit: [number, number][] = []
    for (let r = 0; r < Math.floor(h / 26) - 1; r++) for (let c = 0; c < Math.floor(w / 22); c++) if (rng.next() < 0.16) lit.push([x + 10 + c * 22, GROUND - h + 16 + r * 26])
    made.push({ x, w, h, lit })
    x += w + rng.range(-2, 16)
  }
  return made
})()

/** Karachi's skyline at night: the Quaid's mausoleum, Teen Talwar, Habib Bank Plaza and Merewether Tower behind one long road. */
export function NightStreet({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 1600 520" preserveAspectRatio="xMidYMax slice" aria-hidden className={cn('block', className)}>
      <defs>
        <linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffdf9a" stopOpacity="0.62" /><stop offset="1" stopColor="#ffdf9a" stopOpacity="0" /></linearGradient>
        <radialGradient id={`${id}-pool`}><stop offset="0" stopColor="#ffdf9a" stopOpacity="0.5" /><stop offset="1" stopColor="#ffdf9a" stopOpacity="0" /></radialGradient>
      </defs>
      <g fill="#0d3b48">
        {/* Mazar-e-Quaid */}
        <path d="M316 430 334 296h132l18 134zM340 296a60 62 0 0 1 120 0zM398 234v-22h4v22z" /><path d="M372 430v-62q0-26 28-44 28 18 28 44v62z" fill="#062a33" />
        {/* Teen Talwar */}
        <path d="M700 430l7-196q6-22 13-34 5 14 6 34l-4 196zM736 430l6-236q6-24 13-38 6 16 7 38l-3 236zM774 430l3-206q4-22 9-36 8 14 11 36l5 206z" />
        {/* Habib Bank Plaza */}
        <path d="M1034 430V128q42-18 84 0v302z" /><path d="M1048 150v270M1062 144v276M1076 142v278M1090 144v276M1104 150v270" stroke="#062a33" strokeWidth={3} />
        {/* Merewether Tower */}
        <path d="M1310 430V292h-6v-10h6l24-84 24 84h6v10h-6v138z" /><circle cx={1334} cy={318} r={12} fill="#062a33" />
      </g>
      <g fill="#0a3340">{blocks.map((b) => <path key={b.x} d={`M${b.x} ${GROUND}v${-b.h}h${b.w}v${b.h}z`} />)}</g>
      <g data-windows fill="#e8b95e">{blocks.flatMap((b) => b.lit.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={9} height={12} rx={1} opacity={0.75} />))}</g>
      <path d={`M0 ${GROUND}h1600v90H0z`} fill="#041d24" /><path d={`M0 ${GROUND + 46}h1600`} stroke="#2f7488" strokeWidth={4} strokeDasharray="56 44" opacity={0.55} />
      {lamps.map((x) => (
        <g key={x} transform={`translate(${x} ${GROUND + 6})`}>
          <g data-lamp><path d="M-74-206h40L22 26h-152z" fill={`url(#${id}-cone)`} /><ellipse cx={-54} cy={26} rx={92} ry={20} fill={`url(#${id}-pool)`} /></g>
          <path d="M0 0v-196q0-16-16-16h-32" fill="none" stroke="#25596a" strokeWidth={6} /><path d="M-76-218h42v10h-42z" fill="#25596a" /><path data-lamp d="M-74-209h38v5h-38z" fill="#fff0c2" />
        </g>
      ))}
    </svg>
  )
}
