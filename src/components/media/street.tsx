import type { ReactNode } from 'react'
import type { SceneLight } from '@/domain/types'
import { seeded } from '@/lib/random'

/** Shared pieces of a Karachi street: sky, apartment blocks with water tanks, wires, road and traffic. */

export interface Palette {
  sky: [string, string]
  far: string
  mid: string
  near: string
  trim: string
  glass: string
  lit: string
  path: string
  road: string
  line: string
  wire: string
}

export const palettes: Record<SceneLight, Palette> = {
  day: { sky: ['#a9d3dc', '#f3ead6'], far: '#c3d0cb', mid: '#d9c7a8', near: '#c9ae8a', trim: '#a88b68', glass: '#7f98a0', lit: '#7f98a0', path: '#cbbfa8', road: '#6b7277', line: '#e9e2cf', wire: '#3d4a50' },
  dusk: { sky: ['#41607a', '#f0a878'], far: '#9c7c84', mid: '#6d5c6e', near: '#52495e', trim: '#3f394b', glass: '#3a3a4d', lit: '#ffcf7d', path: '#5f5663', road: '#3d434f', line: '#b9a79c', wire: '#23242f' },
  night: { sky: ['#06151c', '#1c4350'], far: '#153642', mid: '#112b36', near: '#0d222b', trim: '#0a1a21', glass: '#0b1d25', lit: '#e8b95e', path: '#1a313a', road: '#16262d', line: '#3f5961', wire: '#050e12' },
  rain: { sky: ['#5d747d', '#b3bfbe'], far: '#93a4a7', mid: '#8c8f86', near: '#74786f', trim: '#5c625c', glass: '#4f6168', lit: '#f2cf86', path: '#7d827c', road: '#4d585d', line: '#a3aca9', wire: '#2b373c' },
}

export const HORIZON = 300

function Block({ x, w, h, p, fill, rng, lights }: { x: number; w: number; h: number; p: Palette; fill: string; rng: ReturnType<typeof seeded>; lights: number }) {
  const top = HORIZON - h
  const cols = Math.max(2, Math.floor(w / 24))
  const rows = Math.max(2, Math.floor((h - 18) / 28))
  const gap = w / cols
  const windows: ReactNode[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = rng.next() < lights
      windows.push(<rect key={`${r}-${c}`} x={x + c * gap + gap / 2 - 6} y={top + 14 + r * 28} width={12} height={15} rx={1} fill={lit ? p.lit : p.glass} opacity={lit ? 0.95 : 0.75} />)
    }
  }
  const roof = rng.next()
  return (
    <g>
      <rect x={x} y={top} width={w} height={h} fill={fill} />
      <rect x={x - 2} y={top - 4} width={w + 4} height={6} fill={p.trim} />
      {windows}
      {rows > 2 && rng.next() > 0.4 && <rect x={x + 4} y={top + 34} width={w - 8} height={4} fill={p.trim} opacity={0.8} />}
      {roof < 0.6 ? (
        <g fill={p.trim}><rect x={x + w * 0.2} y={top - 26} width={24} height={16} rx={4} /><path d={`M${x + w * 0.2 + 4} ${top - 10}v8M${x + w * 0.2 + 20} ${top - 10}v8`} stroke={p.trim} strokeWidth={3} /></g>
      ) : (
        <path d={`M${x + w * 0.6} ${top - 2}v-26m-8 6h16m-12 7h8`} stroke={p.trim} strokeWidth={2.5} />
      )}
    </g>
  )
}

function Mosque({ x, p }: { x: number; p: Palette }) {
  return (
    <g fill={p.far}>
      <path d={`M${x} ${HORIZON}V230q0-6 6-6h10q2-40 36-52 34 12 36 52h10q6 0 6 6v70z`} />
      <path d={`M${x + 52} 172v-14`} stroke={p.far} strokeWidth={3} />
      <rect x={x + 120} y={140} width={13} height={160} /><path d={`M${x + 117} 140h19l-9.5-26z`} /><rect x={x + 115} y={170} width={23} height={6} />
    </g>
  )
}

export function Backdrop({ id, seed, light, road = true }: { id: string; seed: number; light: SceneLight; road?: boolean }) {
  const p = palettes[light]
  const rng = seeded(seed)
  const lights = light === 'night' ? 0.34 : light === 'dusk' ? 0.4 : light === 'rain' ? 0.12 : 0
  const far: ReactNode[] = []
  for (let x = -10; x < 810; ) {
    const w = rng.range(46, 92)
    far.push(<rect key={x} x={x} y={HORIZON - rng.range(90, 190)} width={w + 1} height={200} fill={p.far} />)
    x += w
  }
  const blocks: ReactNode[] = []
  const gapAt = rng.range(180, 520)
  for (let x = -14; x < 810; ) {
    const w = rng.range(72, 128)
    // Leave a gap so the far skyline shows through.
    if (Math.abs(x + w / 2 - gapAt) > 80) blocks.push(<Block key={x} x={x} w={w} h={rng.range(92, 186)} p={p} fill={rng.next() > 0.5 ? p.mid : p.near} rng={rng} lights={lights} />)
    x += w + rng.range(-2, 8)
  }
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={p.sky[0]} /><stop offset="1" stopColor={p.sky[1]} /></linearGradient>
      </defs>
      <rect width={800} height={320} fill={`url(#${id}-sky)`} />
      {light === 'dusk' && <circle cx={gapAt} cy={236} r={34} fill="#ffd9a0" opacity={0.9} />}
      <g opacity={0.75}>{far}</g>
      <Mosque x={gapAt - 62} p={p} />
      {blocks}
      <rect y={HORIZON} width={800} height={200} fill={p.path} />
      <rect y={HORIZON + 24} width={800} height={6} fill={p.trim} opacity={0.55} />
      {road && <rect y={HORIZON + 30} width={800} height={170} fill={p.road} />}
      {road && [0, 1, 2, 3, 4].map((i) => <rect key={i} x={30 + i * 180} y={412} width={92} height={7} fill={p.line} opacity={0.75} />)}
    </g>
  )
}

export function Wires({ p, from = 70, to = 730, y = 120 }: { p: Palette; from?: number; to?: number; y?: number }) {
  const mid = (from + to) / 2
  return (
    <g fill="none" stroke={p.wire}>
      <path d={`M${from} 332V${y - 10}M${to} 332V${y - 10}M${from - 20} ${y}h40M${to - 20} ${y}h40`} strokeWidth={6} />
      {[0, 6, 14, 26].map((sag, i) => <path key={sag} d={`M${from - 160} ${y + i * 5}Q${from - 60} ${y + 20 + sag} ${from} ${y + i * 5}Q${mid} ${y + 44 + sag * 1.4} ${to} ${y + i * 5}Q${to + 80} ${y + 26 + sag} ${to + 160} ${y + i * 5}`} strokeWidth={2} />)}
    </g>
  )
}

const wheel = (cx: number, r: number) => <g key={cx}><circle cx={cx} cy={r === 11 ? 60 : 58} r={r} fill="#1c2226" /><circle cx={cx} cy={r === 11 ? 60 : 58} r={r * 0.45} fill="#8d979b" /></g>

export function Car({ x, y, s = 1, color = '#b9443a', lamps }: { x: number; y: number; s?: number; color?: string; lamps?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M2 54V38q0-7 8-9l20-4 17-18q4-4 10-4h36q6 0 10 4l17 18 14 3q8 2 8 10v16z" fill={color} />
      <path d="M38 25 51 11q2-2 6-2h15v16zM79 9h13q4 0 6 2l13 14H79z" fill="#22343b" opacity={0.85} />
      <rect y={42} width={142} height={4} fill="#000" opacity={0.16} />
      {wheel(32, 13)}{wheel(110, 13)}
      <rect x={136} y={34} width={7} height={8} rx={2} fill={lamps ? '#ffe9b0' : '#f3efe4'} /><rect x={0} y={34} width={5} height={8} rx={2} fill="#e2412f" />
      {lamps && <path d="M143 34 210 20v44l-67-22z" fill="#ffe9b0" opacity={0.28} />}
    </g>
  )
}

/** The green and yellow CNG rickshaw. */
export function Rickshaw({ x, y, s = 1, lamps }: { x: number; y: number; s?: number; lamps?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M4 56V20Q6 4 22 4h50q12 0 18 12l12 22q4 6 4 12v6z" fill="#2c7f57" />
      <path d="M4 20Q6 4 22 4h50q12 0 18 12v4z" fill="#e8b533" />
      <path d="M12 22h26v16H12zM44 22h22v30H44z" fill="#14272b" opacity={0.85} /><path d="M73 22h16l8 16H73z" fill="#a9c6c8" opacity={0.85} />
      <path d="M4 44h100" stroke="#e8b533" strokeWidth={3} />
      {wheel(24, 11)}{wheel(90, 11)}
      <circle cx={104} cy={44} r={4} fill={lamps ? '#ffe9b0' : '#f3efe4'} />
      {lamps && <path d="M106 42 160 30v32l-54-16z" fill="#ffe9b0" opacity={0.28} />}
    </g>
  )
}

/** A figure in shalwar kameez, drawn as a simple silhouette. */
export function Person({ x, y, s = 1, kameez = '#3d5560', skin = '#8a5a3c', dupatta }: { x: number; y: number; s?: number; kameez?: string; skin?: string; dupatta?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-9 -30 -11 0h8l3-24 3 24h8L9 -30z" fill={kameez} opacity={0.75} />
      <path d="M-10 -70q10-7 20 0l5 44q-15 5-30 0z" fill={kameez} />
      <path d="M-10 -68-17 -38M10 -68 17 -38" stroke={kameez} strokeWidth={6} strokeLinecap="round" />
      <circle cy={-83} r={9} fill={skin} />
      <path d="M-9 -84a9 9 0 0 1 18 0q-9-6-18 0z" fill="#1d1a1a" />
      {dupatta && <path d="M-11 -84Q0 -102 11 -84L14 -58Q0 -64 -14 -56z" fill={dupatta} />}
    </g>
  )
}
