import { ArrowRight, RefreshCw, TriangleAlert, Waves } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { modeText } from '@/config/travel'
import { routeAnalyst } from '@/data/ai/routeAnalyst'
import { routeService } from '@/data/routing/service'
import { sampleTrips } from '@/data/sampleTrips'
import { can } from '@/domain/access'
import { delayOf, formatMinutes, type RouteOption, type RouteReading, type TravelMode, type TripPlan } from '@/domain/commute'
import type { LatLng } from '@/domain/geo'
import { formatDistance } from '@/domain/geo'
import { veinPoint } from '@/domain/ripple'
import { cn } from '@/lib/cn'
import { useRoads } from '@/store/roads'
import { useSession } from '@/store/session'
import { useTrip } from '@/store/trip'
import { RouteRibbon } from '../commute/RouteRibbon'
import { hazardName, troubleLine } from '../commute/words'
import { Reveal } from '../motion/Reveal'
import { AiTag, Badge, Button, DemoTag, Segmented, severityIcon, Skeleton } from '../ui'
import { CityVeins, type Camera, type Project } from './CityVeins'
import { Column, Part, useNear, useOnScreen } from './parts'
import { useSite } from './site'

const modes: TravelMode[] = ['car', 'motorbike', 'rickshaw']

/** Fits some places into the part of the picture the words leave free. */
function fit(points: LatLng[], width: number, height: number): Camera {
  const wide = width >= 1024
  const room = wide ? { left: width * 0.56, top: 130, right: 90, bottom: 120 } : { left: 44, top: 60, right: 44, bottom: 54 }
  const own = points.map(veinPoint)
  const [xs, ys] = [own.map((p) => p[0]), own.map((p) => p[1])]
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min(4.5, (width - room.left - room.right) / Math.max(40, east - west), (height - room.top - room.bottom) / Math.max(40, south - north))
  return { scale, x: room.left + (width - room.left - room.right - (west + east) * scale) / 2, y: room.top + (height - room.top - room.bottom - (north + south) * scale) / 2 }
}

/** Plans a sample trip against the city as it is now. The newest request wins. */
function usePlan(id: string, by: TravelMode, near: boolean) {
  const roads = useRoads()
  const [state, setState] = useState<{ plan: TripPlan | null; reading: RouteReading | null; failed: boolean }>({ plan: null, reading: null, failed: false })
  const [again, setAgain] = useState(0)
  useEffect(() => {
    if (!roads || !near) return
    let active = true
    const { from, to } = sampleTrips.find((t) => t.id === id)!
    routeService.plan({ from, to, by, leaveIn: 0 }, roads).then(async (plan) => {
      if (!active) return
      setState({ plan, reading: null, failed: false })
      const reading = await routeAnalyst.read(plan).catch(() => null)
      if (active) setState({ plan, reading, failed: false })
    }).catch(() => active && setState({ plan: null, reading: null, failed: true }))
    return () => {
      active = false
    }
  }, [id, by, roads, near, again])
  return { ...state, retry: () => setAgain((n) => n + 1) }
}

const lineOf = (path: LatLng[], project: Project) => path.map((p, i) => { const [x, y] = project(p); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}` }).join('')

/**
 * The ways, drawn over the roads they use. The chosen one is lit, with a light running along it. The drawing
 * has a layer of its own and the light is a small dot that glides, so nothing large is painted twice.
 */
function Ways({ routes, chosen, project, still, moving }: { routes: RouteOption[]; chosen: RouteOption; project: Project; still: boolean; /** On screen, so worth animating. */ moving: boolean }) {
  const lit = useMemo(() => lineOf(chosen.path, project), [chosen, project])
  const trouble = chosen.stretches.filter((s) => s.level && !s.foot)
  const draw = { initial: { pathLength: still ? 1 : 0 }, animate: { pathLength: 1 }, transition: { duration: 1.3, ease: [0.65, 0, 0.35, 1] as const } }
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full will-change-transform" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {routes.filter((r) => r.id !== chosen.id).map((r) => <path key={r.id} d={lineOf(r.path, project)} stroke="var(--ink-2)" strokeWidth={3} strokeDasharray="1 9" />)}
        <g key={lit}>
          <motion.path d={lit} stroke="var(--pulse)" strokeWidth={13} opacity={0.16} {...draw} />
          <motion.path d={lit} stroke="var(--pulse)" strokeWidth={4.5} {...draw} />
          {trouble.map((s, i) => <motion.path key={i} d={lineOf(s.path, project)} className={`level-${s.level}`} stroke="var(--level)" strokeWidth={5} initial={{ opacity: still ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.3 }} />)}
        </g>
      </svg>
      {!still && <span key={`light-${lit}`} className="route-light" style={{ offsetPath: `path("${lit}")`, animationPlayState: moving ? 'running' : 'paused' }} />}
    </>
  )
}

function Labels({ plan, chosen, project }: { plan: TripPlan; chosen: RouteOption; project: Project }) {
  const { from, to } = plan.trip
  // The water someone is being led around, or into, matters more than anything else on the picture.
  const water = plan.routes.flatMap((r) => r.hazards.filter((h) => h.blocks))[0]
  const place = (at: LatLng) => { const [left, top] = project(at); return { left, top } }
  return (
    <>
      <span className="absolute size-5 -translate-1/2 rounded-full border-[5px] border-pulse bg-harbour ring-2 ring-harbour" style={place(from.position)} />
      <span className="absolute -translate-x-1/2 translate-y-4 rounded-sm bg-harbour-deep/85 px-2 py-0.5 text-small font-semibold whitespace-nowrap" style={place(from.position)}>{from.name}</span>
      <span className="absolute size-5 -translate-1/2 rounded-full bg-pulse ring-4 ring-harbour" style={place(to.position)} />
      <span className="absolute -translate-x-1/2 -translate-y-[calc(100%+1rem)] rounded-sm bg-harbour-deep/85 px-2 py-0.5 text-small font-semibold whitespace-nowrap" style={place(to.position)}>{to.name.replace(/ of .*$/, '')}</span>
      {water && (
        <motion.span key={water.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, delay: 0.3 }} className="absolute flex -translate-1/2 items-center gap-1.5 rounded-md bg-critical px-2.5 py-1.5 text-small font-semibold whitespace-nowrap text-on-critical shadow-float" style={place(water.at)}>
          <Waves size={15} strokeWidth={2.6} aria-hidden />{water.depthCm} cm deep
        </motion.span>
      )}
      {chosen.hazards.filter((h) => !h.blocks && h.id !== water?.id).slice(0, 2).map((h) => {
        const Icon = severityIcon[h.level]
        return <motion.span key={h.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className={`level-${h.level} absolute flex -translate-1/2 items-center gap-1.5 rounded-md bg-(--level-soft) px-2 py-1 text-small font-semibold whitespace-nowrap text-(--level-ink) max-sm:hidden`} style={place(h.at)}><Icon size={14} strokeWidth={2.6} aria-hidden />{hazardName[h.kind]}</motion.span>
      })}
    </>
  )
}

/** One way there, as a choice. */
function WayRow({ route, usual, scale, on, onPress }: { route: RouteOption; usual: number; scale: number; on: boolean; onPress: () => void }) {
  const more = delayOf(route, usual)
  return (
    <button type="button" aria-pressed={on} onClick={onPress} className="block w-full rounded-lg border border-line bg-harbour-deep/60 p-4 text-left transition-[border-color,background-color,scale] duration-150 hover:border-vein-main active:scale-[0.99] aria-pressed:border-pulse aria-pressed:bg-harbour-deep">
      <span className="flex items-baseline justify-between gap-3">
        <span className={cn('display-face tabular text-[1.75rem] leading-none tracking-[-0.02em]', !route.passable && 'text-ink-3 line-through decoration-2')}>{formatMinutes(route.minutes)}</span>
        {!route.passable ? <Badge tone="critical" icon={Waves}>Under water</Badge> : route.tags.includes('recommended') ? <Badge tone="primary">Recommended</Badge> : null}
      </span>
      <span className="mt-2 block text-body font-semibold">{route.tags.includes('usual') ? 'The usual way' : 'Another way'}{route.via.length ? `, by ${route.via[0]}` : ''}</span>
      <span className="tabular block text-small text-ink-2">{formatDistance(route.km * 1000)}{route.passable && more >= 2 ? `, ${more} min more than on a dry day` : ''}. {troubleLine(route.hazards)}</span>
      <RouteRibbon route={route} scale={scale} active={on} className="mt-2.5" />
    </button>
  )
}

/** Smart commute, planned here and now against the same floods, queues and reports as the rest of the page. */
export function CommuteDemo() {
  const { still } = useSite()
  const root = useRef<HTMLElement>(null)
  const near = useNear(root, '500px')
  const seen = useOnScreen(root)
  const [id, setId] = useState(sampleTrips[0]!.id)
  const [by, setBy] = useState<TravelMode>('car')
  const [picked, setPicked] = useState<string | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const { plan, reading, failed, retry } = usePlan(id, by, near)
  const navigate = useNavigate()
  const { role, setRole } = useSession()
  const change = useTrip((s) => s.change)
  useEffect(() => setPicked(null), [id, by])

  const trip = sampleTrips.find((t) => t.id === id)!
  const current = plan && plan.trip.from.id === trip.from.id && plan.trip.by === by ? plan : null
  // The best way, and the way someone would take without knowing.
  const shown = useMemo(() => {
    const [best, ...rest] = current?.routes ?? []
    if (!best) return []
    return [best, rest.find((r) => r.tags.includes('usual')) ?? rest[0]].filter((r): r is RouteOption => Boolean(r))
  }, [current])
  const chosen = shown.find((r) => r.id === picked) ?? shown[0] ?? null
  const frame = useMemo(() => (shown.length ? shown.flatMap((r) => r.path) : [trip.from.position, trip.to.position]), [shown, trip])
  const camera = useCallback((width: number, height: number) => fit(frame, width, height), [frame])
  const onProject = useCallback((next: Project) => setProject(() => next), [])
  const scale = Math.max(1, current?.usualMinutes ?? 0, ...shown.map((r) => r.minutes))

  const planOwn = () => {
    if (!can(role, 'commute.plan')) setRole('citizen')
    change({ from: trip.from, to: trip.to, by, leaveIn: 0 })
    void navigate('/citizen/commute')
  }
  return (
    <Part ref={root} id="commute" label="Smart commute" data-theme="dark" className="relative isolate overflow-hidden bg-harbour py-0 text-ink sm:py-0">
      <Column className="pt-20 pb-14 sm:pt-28 lg:min-h-[56rem] lg:pb-24">
        <div className="lg:w-[46%]">
          <Reveal from="left">
            <h2 className="text-title">Know about the water before you reach it</h2>
            <p className="mt-5 max-w-[34rem] text-lead text-ink-2">Smart commute checks today’s floods, queues and reports on nearly 13,000 stretches of Karachi road, then looks for a way round.</p>
          </Reveal>
          <Reveal from="below" className="mt-8 grid gap-4">
            <div role="group" aria-label="Choose a trip" className="flex flex-wrap gap-2">
              {sampleTrips.map(({ id: own, who, icon: Icon }) => (
                <button key={own} type="button" aria-pressed={own === id} onClick={() => setId(own)} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line-strong px-3.5 text-body font-semibold text-ink-2 transition-[border-color,background-color,color,scale] duration-150 hover:text-ink active:scale-[0.97] aria-pressed:border-pulse aria-pressed:bg-primary-soft aria-pressed:text-primary-ink"><Icon size={18} aria-hidden />{who}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Segmented label="Travel by" options={modes.map((m) => ({ value: m, label: modeText[m].label, icon: modeText[m].icon }))} value={by} onValueChange={setBy} /></div>
          </Reveal>
          <div className="mt-6 grid gap-3 lg:min-h-[23rem]" aria-live="polite" aria-busy={!current}>
            {failed ? <p className="rounded-lg bg-harbour-deep p-4 text-body"><TriangleAlert size={18} aria-hidden className="mr-2 inline-block text-high" />The planner did not answer. <Button size="sm" variant="ghost" icon={RefreshCw} onClick={retry}>Try again</Button></p>
              : !current ? <><span className="sr-only">Planning the trip</span><Skeleton className="h-32 rounded-lg" /><Skeleton className="h-32 rounded-lg" /></>
              : (
                <>
                  <p className="text-body text-ink-2"><span className="font-semibold text-ink">{trip.from.name} to {trip.to.name}.</span> On a normal day this takes {formatMinutes(current.usualMinutes)}.</p>
                  {shown.map((r) => <WayRow key={r.id} route={r} usual={current.usualMinutes} scale={scale} on={r.id === chosen?.id} onPress={() => setPicked(r.id)} />)}
                </>
              )}
          </div>
          <AnimatePresence mode="wait">
            {current && reading && <motion.div key={`${id}-${by}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="mt-3 rounded-lg bg-ai-soft p-4"><AiTag>Simulated AI</AiTag><p className="mt-2 text-body"><strong className="font-semibold">{reading.title}.</strong> {reading.body}</p></motion.div>}
          </AnimatePresence>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3"><Button size="lg" trailingIcon={ArrowRight} onClick={planOwn}>Open this in the planner</Button><DemoTag>Mock road readings</DemoTag></div>
        </div>
      </Column>
      <div aria-hidden className="relative h-[26rem] lg:absolute lg:inset-0 lg:-z-10 lg:h-auto">
        {near && <CityVeins className="absolute inset-0" camera={camera} beat={null} still={still} onProject={onProject} />}
        <div aria-hidden className="pointer-events-none absolute inset-0 max-lg:hidden lg:bg-linear-to-r lg:from-harbour lg:from-38% lg:via-harbour/70 lg:via-50% lg:to-transparent lg:to-66%" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-harbour to-transparent" />
        {project && current && chosen && <><Ways routes={shown} chosen={chosen} project={project} still={still} moving={seen} /><Labels plan={current} chosen={chosen} project={project} /></>}
      </div>
    </Part>
  )
}
