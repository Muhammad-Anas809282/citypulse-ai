import { useId, type ReactNode, type Ref } from 'react'
import type { DrawnMedia, SceneId, SceneLight } from '@/domain/types'
import { cn } from '@/lib/cn'
import { seeded } from '@/lib/random'
import { Backdrop, Car, palettes, Person, Rickshaw, Wires, type Palette } from './street'

interface SceneProps {
  id: string
  seed: number
  light: SceneLight
  p: Palette
  fixed: boolean
  /** Adds SMIL motion, which the SVG timeline can pause and scrub like a video. */
  live: boolean
}

function Drift({ live, by, dur, children }: { live: boolean; by: string; dur: number; children: ReactNode }) {
  return <g>{live && <animateTransform attributeName="transform" type="translate" values={by} dur={`${dur}s`} repeatCount="indefinite" />}{children}</g>
}

const wave = (y: number, amp: number) => {
  let d = `M-200 ${y}`
  for (let x = -200; x < 1000; x += 100) d += `q25 ${-amp} 50 0t50 0`
  return d
}

function Rain({ seed, live }: { seed: number; live: boolean }) {
  const rng = seeded(seed + 7)
  const drops = Array.from({ length: 70 }, () => [rng.range(-40, 860), rng.range(0, 500), rng.range(12, 26)] as const)
  const sheet = (dy: number) => drops.map(([x, y, l], i) => <path key={`${dy}-${i}`} d={`M${x} ${y + dy}l${-l * 0.25} ${l}`} />)
  return (
    <g stroke="#e6eff0" strokeWidth={1.6} strokeLinecap="round" opacity={0.5}>
      <Drift live={live} by="0 0;-125 500" dur={0.9}>{sheet(0)}<g transform="translate(125 0)">{sheet(-500)}</g></Drift>
    </g>
  )
}

/** Fresh asphalt over a repair, with a clean edge. */
const Patch = ({ d }: { d: string }) => <><path d={d} fill="#2f373b" /><path d={d} fill="none" stroke="#000" strokeWidth={3} opacity={0.25} /></>

/** A worker in a high-visibility vest, standing by finished work. */
const Crew = ({ x, y, s = 1.2 }: { x: number; y: number; s?: number }) => (
  <g><Person x={x} y={y} s={s} kameez="#d97b2b" /><path d={`M${x - 11 * s} ${y - 52 * s}h${22 * s}v${5 * s}h${-22 * s}z`} fill="#f4e9a8" /></g>
)

function Flood({ seed, light, live, fixed }: SceneProps) {
  if (fixed) {
    return (
      <>
        <Person x={196} y={398} s={1.05} kameez="#8c3f4f" dupatta="#d9a441" /><Person x={238} y={402} s={0.8} kameez="#dfe5e2" />
        <Car x={396} y={330} s={1.7} color={seed % 2 ? '#c2c8c6' : '#a8402f'} />
        <g fill="#a9bcc0" opacity={0.4}><ellipse cx={300} cy={470} rx={84} ry={10} /><ellipse cx={640} cy={482} rx={56} ry={7} /></g>
        <Crew x={708} y={452} /><path d="M716 452q-60 26-150 14" stroke="#c9a227" strokeWidth={7} fill="none" strokeLinecap="round" />
      </>
    )
  }
  const dark = light === 'dusk'
  const water = dark ? '#5b5563' : light === 'rain' ? '#77796a' : '#8f866c'
  const shine = dark ? '#f0a878' : '#c9ccba'
  return (
    <>
      <Person x={196} y={398} s={1.05} kameez="#8c3f4f" dupatta="#d9a441" />
      <Person x={238} y={402} s={0.8} kameez="#dfe5e2" />
      <Car x={396} y={330} s={1.7} color={seed % 2 ? '#c2c8c6' : '#a8402f'} />
      <path d="M0 384h800v116H0z" fill={water} opacity={0.94} />
      <path d="M0 352h800v34H0z" fill={water} opacity={0.72} />
      <g fill="none" stroke={shine} strokeLinecap="round">
        <Drift live={live} by="0 0;100 0" dur={3}><path d={wave(388, 5)} strokeWidth={3} opacity={0.6} /></Drift>
        <Drift live={live} by="0 0;-100 0" dur={4}><path d={wave(424, 7)} strokeWidth={3} opacity={0.42} /></Drift>
        <Drift live={live} by="0 0;100 0" dur={6}><path d={wave(468, 9)} strokeWidth={4} opacity={0.32} /></Drift>
      </g>
      <Drift live={live} by="0 0;14 -3;0 0" dur={4}>
        <path d="M300 440q16-9 32 0l-4 9h-24z" fill="#e9ecea" /><rect x={120} y={452} width={26} height={9} rx={4} fill="#3b7bb0" transform="rotate(-12 133 456)" /><path d="M640 446l20-7 8 9-22 8z" fill="#c2574a" />
      </Drift>
      {light === 'rain' && <Rain seed={seed} live={live} />}
    </>
  )
}

function Manhole({ light, fixed }: SceneProps) {
  if (fixed) {
    return (
      <>
        <Rickshaw x={60} y={296} s={0.95} lamps={light === 'dusk'} />
        <ellipse cx={490} cy={430} rx={112} ry={38} fill="#9aa09d" /><ellipse cx={490} cy={428} rx={98} ry={31} fill="#5b6468" />
        <path d="M414 416h152M398 428h184M414 440h152M452 402v53M490 398v61M528 402v53" stroke="#434b4f" strokeWidth={4} />
        <Crew x={676} y={450} />
      </>
    )
  }
  return (
    <>
      <Rickshaw x={60} y={296} s={0.95} lamps={light === 'dusk'} />
      <path d="M470 402l-62-16-34 10-44-6M560 442l60 14 30-8 54 18M420 446l-50 22-20 24" fill="none" stroke="#000" strokeWidth={3.5} opacity={0.28} />
      <ellipse cx={490} cy={430} rx={112} ry={38} fill="#8b8f8c" /><ellipse cx={490} cy={430} rx={98} ry={31} fill="#0a0f11" />
      <path d="M392 430a98 31 0 0 0 196 0 98 24 0 0 1-196 0z" fill="#394146" />
      <g fill="none" stroke="#15191b" strokeWidth={22}><ellipse cx={336} cy={436} rx={38} ry={16} /></g>
      <ellipse cx={336} cy={431} rx={38} ry={14} fill="none" stroke="#3a4246" strokeWidth={5} />
      <path d="M340 432 356 262" stroke="#7b5836" strokeWidth={7} strokeLinecap="round" />
      <path d="M355 268q28-10 40 6 12 12 30 4l-6 38q-18 8-32-4-12-12-36-4z" fill="#c8322a" />
    </>
  )
}

function SignalHead({ x, y, working }: { x: number; y: number; working: boolean }) {
  const lamps = working ? ['#e5412f', '#4b3a1c', '#17382a'] : ['#33211f', '#33291a', '#1a2b23']
  return (
    <g>
      <rect x={x} y={y} width={46} height={116} rx={9} fill="#12181b" /><rect x={x + 3} y={y + 3} width={40} height={110} rx={7} fill="none" stroke="#d6a72f" strokeWidth={3} />
      {lamps.map((c, i) => <circle key={c} cx={x + 23} cy={y + 24 + i * 34} r={13} fill={c} stroke="#000" strokeOpacity={0.5} strokeWidth={2} />)}
      {working && <circle cx={x + 23} cy={y + 24} r={24} fill="#e5412f" opacity={0.25} />}
    </g>
  )
}

function Signal({ light, live, fixed }: SceneProps) {
  const lamps = light === 'dusk'
  const working = fixed || light === 'day'
  return (
    <>
      <Drift live={live} by="0 0;0 0;16 0;16 0;0 0" dur={6}><Car x={40} y={318} s={1.05} color="#d8d3c5" lamps={lamps} /><Rickshaw x={230} y={312} lamps={lamps} /></Drift>
      <Drift live={live} by="0 0;22 0;22 0;0 0" dur={4}><Car x={-60} y={392} s={1.45} color="#2f6480" lamps={lamps} /><Car x={186} y={396} s={1.4} color="#a33b30" lamps={lamps} /></Drift>
      <path d="M640 500V96q0-22-22-22H396" fill="none" stroke="#283237" strokeWidth={13} />
      <SignalHead x={404} y={74} working={working} /><SignalHead x={618} y={150} working={working} />
    </>
  )
}

function Waste({ seed, fixed, live }: SceneProps) {
  const rng = seeded(seed + 3)
  const colours = ['#23292d', '#e7e9e4', '#3b7a5a', '#386f9c', '#d0b35c', '#2b3236', '#b9473c', '#f0f1ec'] as const
  const bags: ReactNode[] = []
  for (let row = 0; row < 4; row++) {
    const count = 9 - row * 2
    for (let i = 0; i < count; i++) {
      const x = 318 + row * 40 + i * 46 + rng.range(-9, 9)
      const y = 446 - row * 34 + rng.range(-6, 6)
      const r = rng.range(27, 36)
      bags.push(<g key={`${row}-${i}`} fill={rng.pick(colours)}><path d={`M${x - r} ${y + 12}q-4-${r} ${r * 0.7}-${r * 1.05}l${r * 0.2}-9h${r * 0.3}l${r * 0.2} 9q${r * 0.9} 6 ${r * 0.62} ${r * 1.05}q-${r} 12-${r * 2} 0z`} stroke="#000" strokeOpacity={0.14} strokeWidth={2} /></g>)
    }
  }
  return (
    <>
      {fixed && <path d="M330 470q180-30 380 2" stroke="#fff" strokeWidth={3} opacity={0.35} fill="none" />}
      <path d="M96 330h214l-20 128H116z" fill="#2b7a53" /><path d="M96 330h214l-3 18H99z" fill="#1d5a3c" /><path d="M150 352v96M204 352v96M256 352v96" stroke="#1d5a3c" strokeWidth={5} />
      <circle cx={136} cy={464} r={11} fill="#1c2226" /><circle cx={272} cy={464} r={11} fill="#1c2226" />
      {fixed ? (
        <><path d="M88 322h230l-8 12H96z" fill="#1d5a3c" /><Person x={520} y={446} s={1.35} kameez="#d97b2b" /><path d="M548 398 596 456" stroke="#7b5836" strokeWidth={6} /><path d="M586 450l28 4-6 18-30-8z" fill="#c8a765" /></>
      ) : (
        <>
          <g fill="#23292d"><path d="M112 334q4-32 34-34 28 2 32 34z" /><path d="M168 332q6-40 42-40 34 4 38 40z" fill="#e7e9e4" /><path d="M236 334q4-28 30-30 26 4 30 30z" fill="#386f9c" /></g>
          {bags}
          <g fill="#151a1c">
            <path d="M470 288q8-13 24-10l13-7-5 11q-3 15-22 15l-15 7z" />
            <Drift live={live} by="0 0;-60 -34;-130 -10;-60 -34;0 0" dur={6}><path d="M590 214q14-16 26 0 12-16 28 0-14-6-27 8-13-14-27-8z" /></Drift>
            <Drift live={live} by="0 0;50 20;0 0" dur={4}><path d="M430 190q11-12 20 0 10-12 22 0-11-4-21 6-10-10-21-6z" /></Drift>
          </g>
        </>
      )}
    </>
  )
}

function Sparks({ id, light, p, live, fixed }: SceneProps) {
  const night = light === 'night'
  const active = night && !fixed
  const falling = [[438, 0.9], [462, 1.3], [476, 0.7], [450, 1.1], [490, 1.6]] as const
  return (
    <>
      <defs><radialGradient id={`${id}-glow`}><stop offset="0" stopColor="#fff3c4" /><stop offset="0.25" stopColor="#ffc75a" stopOpacity="0.75" /><stop offset="1" stopColor="#ff9d3c" stopOpacity="0" /></radialGradient></defs>
      <g fill="none" stroke={p.wire}>
        {[0, 9, 17, 28, 40].map((sag, i) => <path key={sag} d={`M-20 ${70 + i * 16}Q200 ${150 + sag * 2} 400 ${104 + i * 8}T820 ${60 + i * 18}`} strokeWidth={i % 2 ? 4 : 2.5} />)}
        {!fixed && <path d="M400 120q-60 40-30 90t60 0-20-80M420 130q70 20 40 70t-60-10" strokeWidth={3} />}
      </g>
      <path d="M392 500V60h18v440z" fill={night ? '#2a3a40' : '#4a4452'} /><path d="M320 92h166v12H320zM340 128h126v10H340z" fill={night ? '#2a3a40' : '#4a4452'} />
      <g fill={night ? '#35505a' : '#6d6473'}><rect x={414} y={196} width={76} height={92} rx={6} /><path d="M422 196v-18h8v18M446 196v-22h8v22M470 196v-18h8v18" />{[0, 1, 2, 3].map((i) => <rect key={i} x={424 + i * 16} y={210} width={7} height={64} fill="#000" opacity={0.25} />)}</g>
      {active && (
        <g>
          <circle cx={456} cy={150} r={130} fill={`url(#${id}-glow)`}>{live && <animate attributeName="opacity" values="1;0.25;0.9;0.15;0.15;1;0.4;1" dur="1.5s" repeatCount="indefinite" />}</circle>
          <path d="M456 108l7 28 26-14-15 25 29 7-29 8 13 26-25-16-7 29-7-29-26 14 15-25-29-7 29-8-13-26 25 16z" fill="#fff8dd">{live && <animate attributeName="opacity" values="1;0;1;0;0;1;0.3;1" dur="1.5s" repeatCount="indefinite" />}</path>
          {falling.map(([x, dur]) => (
            <circle key={x} cx={x} cy={210 + dur * 90} r={4} fill="#ffd37a">
              {live && <><animate attributeName="cy" values="160;430" dur={`${dur}s`} repeatCount="indefinite" /><animate attributeName="opacity" values="1;0.8;0" dur={`${dur}s`} repeatCount="indefinite" /></>}
            </circle>
          ))}
        </g>
      )}
      {fixed ? <Crew x={300} y={452} /> : <path d="M250 440h110v10H250zM262 450v26M348 450v26" stroke="#7b5836" strokeWidth={7} fill="#7b5836" />}
    </>
  )
}

function Streetlight({ id, fixed }: SceneProps) {
  const lamps = [{ x: 690, s: 1.35, on: fixed }, { x: 500, s: 1, on: fixed }, { x: 366, s: 0.72, on: true }, { x: 280, s: 0.5, on: true }]
  return (
    <>
      <defs><linearGradient id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffdf9a" stopOpacity="0.75" /><stop offset="1" stopColor="#ffdf9a" stopOpacity="0.04" /></linearGradient></defs>
      <path d="M210 330h50L640 500H-80z" fill="#0f1d23" /><path d="M233 336 210 500M237 336l66 164" stroke="#3f5961" strokeWidth={3} strokeDasharray="20 18" opacity={0.7} />
      {lamps.map(({ x, s, on }) => (
        <g key={x} transform={`translate(${x} ${330 + (s - 0.5) * 130}) scale(${s})`}>
          <path d="M0 0V-236q0-18-18-18h-52" fill="none" stroke="#33474e" strokeWidth={8} /><path d="M-92 -260h34v11h-34z" fill={on ? '#fff0c2' : '#1b272c'} />
          {on && <path d="M-92 -248h34L-14 6h-122z" fill={`url(#${id}-cone)`} />}
        </g>
      ))}
      <Person x={150} y={470} s={1.3} kameez="#24404a" skin="#5b3f30" /><path d="M170 424l70 30-14 26z" fill="#dff0f2" opacity={0.3} />
    </>
  )
}

function Leak({ live, fixed }: SceneProps) {
  if (fixed) {
    return (
      <>
        <Car x={596} y={300} s={0.95} color="#ded9cc" />
        <Patch d="M244 420h190l22 42H214z" /><path d="M470 470q90-10 200 6" stroke="#8fa3a8" strokeWidth={8} fill="none" opacity={0.4} strokeLinecap="round" />
        <Crew x={164} y={452} />
      </>
    )
  }
  // Pressure throws the water one way, so it reads as a burst main and not a fountain.
  const jets = [[60, 60, 6], [112, 118, 9], [172, 150, 12], [226, 128, 9], [268, 84, 6]] as const
  return (
    <>
      <Car x={596} y={300} s={0.95} color="#ded9cc" />
      <path d="M250 446q40-26 120-22l150-6q120-6 176 14 60 8 104 4v64H232q-40-26 18-54z" fill="#7d8f93" opacity={0.85} />
      <path d="M340 446q90-18 190-12t270 22v26q-150-8-270-14t-190-22z" fill="#b4cbd0" opacity={0.6} />
      <path d="M280 430l-46-18-34 8M300 456l-40 26M372 452l24 34 40 6M356 424l18-22 44-8" fill="none" stroke="#23292c" strokeWidth={4} opacity={0.55} />
      <path d="M268 440l22-20 30 6 22-12 30 14 18 18-24 16-38-2-28 8z" fill="#1d2427" /><path d="M268 440l22-20 10 14-14 18zM372 428l18 18-24 16-4-20z" fill="#50595d" />
      <g fill="none" stroke="#e9f4f6" strokeLinecap="round">
        {jets.map(([dx, h, w]) => (
          <path key={dx} d={`M330 440Q${330 + dx * 0.4} ${440 - h * 1.95} ${330 + dx} 448`} strokeWidth={w} strokeDasharray="34 9 16 9" opacity={0.85}>
            {live && <animate attributeName="stroke-dashoffset" values="68;0" dur="0.5s" repeatCount="indefinite" />}
          </path>
        ))}
      </g>
      <g fill="#e9f4f6">{[[92, 288], [150, 276], [214, 306], [262, 346], [300, 392], [40, 356]].map(([dx, y]) => <circle key={dx} cx={330 + dx!} cy={y} r={4.5} />)}</g>
      <Person x={164} y={452} s={1.2} kameez="#a8683a" /><path d="M128 440h26l-4 28h-18z" fill="#3b7bb0" />
    </>
  )
}

function Billboard({ live, p, fixed }: SceneProps) {
  return (
    <>
      <path d="M330 420 344 190M610 420 596 190" stroke="#3b3a47" strokeWidth={15} /><path d="M334 350l264-90M606 350 340 260" stroke="#3b3a47" strokeWidth={6} />
      <g transform={fixed ? undefined : 'rotate(9 344 190)'}>
        <g>
          {live && !fixed && <animateTransform attributeName="transform" type="rotate" values="0 344 190;3.5 344 190;-1 344 190;2.5 344 190;0 344 190" dur="4s" repeatCount="indefinite" />}
          <rect x={300} y={52} width={350} height={150} fill="#e9dfcf" stroke="#2c2b36" strokeWidth={9} />
          <path d="M304 56h200v142H304z" fill="#c4573f" /><circle cx={386} cy={124} r={42} fill="#f0b04f" /><path d="M524 88h100M524 112h78M524 136h92" stroke="#6b5f5a" strokeWidth={9} />
          <path d="M504 198 560 128 646 198z" fill={p.sky[1]} />{!fixed && <path d="M504 198q40 34 26 70 30-30 30-72z" fill="#c4573f" />}
        </g>
      </g>
      <Drift live={live} by="0 0;320 0" dur={6}><Car x={60} y={346} s={1.2} color="#2f6480" lamps /></Drift>
      <Drift live={live} by="0 0;-190 0" dur={6}><Rickshaw x={560} y={392} s={1.35} lamps /></Drift>
    </>
  )
}

function CaveIn({ light, seed, fixed }: SceneProps) {
  if (fixed) {
    return (
      <>
        <Car x={20} y={300} s={1} color={seed % 2 ? '#d8d3c5' : '#2f6480'} lamps={light === 'dusk'} />
        <Patch d="M306 392h380l44 80H262z" /><path d="M330 428h92M470 428h92M610 428h70" stroke="#e9e2cf" strokeWidth={7} />
        <Crew x={222} y={456} />
      </>
    )
  }
  return (
    <>
      <Car x={20} y={300} s={1} color={seed % 2 ? '#d8d3c5' : '#2f6480'} lamps={light === 'dusk'} />
      <path d="M300 416l48-32 70 8 58-22 92 16 74-6 44 40-30 38-84 10-66 18-92-14-74 2z" fill="#a08a68" />
      <path d="M322 418l38-22 62 8 58-20 84 14 66-4 32 28-26 28-76 6-66 16-86-14-60 2z" fill="#3b2f25" />
      <path d="M352 424l32-10 48 6 52-14 70 12 60-4 14 16-22 16-66 4-58 12-72-12-48 0z" fill="#15110e" />
      <path d="M430 470q60-26 140 2" stroke="#6f7f86" strokeWidth={13} fill="none" /><path d="M300 416l-54-14-40 12M686 420l50-18 60 6" stroke="#000" strokeWidth={3} opacity={0.35} fill="none" />
      <g>
        <path d="M250 474V330M420 474V330" stroke="#5a6266" strokeWidth={8} /><rect x={226} y={338} width={220} height={34} fill="#f2efe6" />
        {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${232 + i * 44} 372l22-34h20l-22 34z`} fill="#d2402f" />)}
        <circle cx={250} cy={326} r={9} fill="#f0a030" /><circle cx={420} cy={326} r={9} fill="#f0a030" />
      </g>
    </>
  )
}

const scenes: Record<SceneId, (props: SceneProps) => ReactNode> = {
  flood: Flood, manhole: Manhole, signal: Signal, waste: Waste, sparks: Sparks, streetlight: Streetlight, leak: Leak, billboard: Billboard, cavein: CaveIn,
}

const framings = { wide: '0 0 800 500', close: '250 190 480 300', left: '0 110 600 375' }

export function Scene({ media, live = false, className, ref }: { media: DrawnMedia; live?: boolean; className?: string; ref?: Ref<SVGSVGElement> }) {
  const id = useId()
  const p = palettes[media.light]
  const Subject = scenes[media.scene]
  const wired = media.scene === 'flood' || media.scene === 'waste' || media.scene === 'manhole' || media.scene === 'leak'
  return (
    <svg ref={ref} viewBox={framings[media.framing ?? 'wide']} preserveAspectRatio="xMidYMid slice" role="img" aria-label={media.alt} className={cn('block size-full bg-side', className)}>
      <Backdrop id={id} seed={media.seed} light={media.light} />
      {wired && <Wires p={p} from={media.seed % 2 ? 60 : 130} to={media.seed % 2 ? 690 : 760} y={108} />}
      <Subject id={id} seed={media.seed} light={media.light} p={p} fixed={media.fixed ?? false} live={live} />
    </svg>
  )
}
