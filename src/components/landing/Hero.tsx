import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { ArrowLeft, ArrowRight, Map, Pause, Play, Users } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { demoPath } from '@/config/public'
import { isLive } from '@/lib/mode'
import { pulseSources } from '@/domain/showcase'
import { isOpen } from '@/domain/community'
import type { Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useCommunity, usePublicReports } from '@/store/community'
import { reportPath } from '../community/parts'
import { wizardPath } from '../report/paths'
import { Button, IconButton, SeverityMark, Tooltip } from '../ui'
import { CityVeins, type Camera, type Project, type Spot } from './CityVeins'
import { EnterLink } from './parts'
import { useSite } from './site'

/**
 * Above the words on a phone: the room for the city. It shrinks on short screens, so that every button stays on the
 * first screen. `heroCamera` does the same sum, to keep the city inside it.
 */
const SKY = '[--sky:clamp(11rem,calc(100svh-33.5rem),calc(17.5rem+8vw))]'

/** The city sits to the upper right, so the words can stand in the Arabian Sea. On a phone it goes above them. */
const heroCamera = (width: number, height: number): Camera => {
  if (width >= 1024) return { scale: Math.max(1.02, width / 1300), x: width * 0.7, y: height * 0.47 }
  const full = 280 + width * 0.08
  const sky = Math.min(full, Math.max(176, Math.min(height, window.innerHeight) - 536))
  return { scale: Math.max(0.34, width / 1040) * Math.sqrt(sky / full), x: width * 0.44, y: width * 0.1 + 172 - (full - sky) * 0.6 }
}

const spotOf = (r: Report): Spot => ({ id: r.id, at: r.position, level: r.severity })

/** The highest the middle of a label may be, so it stays clear of the header. */
const UNDER_HEADER = 124

/** The report behind the pulse, written beside its place. */
function BeatLabel({ report, at, width }: { report: Report; at: [number, number]; width: number }) {
  // On the right half of the screen it opens to the left, so it never leaves the page.
  const left = at[0] > width - 340
  return (
    <motion.div
      key={report.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.16 } }}
      transition={{ duration: 0.4, delay: 0.15, ease: ease.out }}
      className="absolute z-10 max-lg:hidden"
      style={{ top: Math.max(at[1], UNDER_HEADER), [left ? 'right' : 'left']: left ? width - at[0] + 24 : at[0] + 24 }}
    >
      <EnterLink to={reportPath(report.id)} className="group block w-72 -translate-y-1/2 rounded-md bg-harbour-deep/92 px-3.5 py-3 text-ink ring-1 ring-vein-main/60 transition-[box-shadow] duration-200 hover:ring-pulse">
        <span className="flex items-start gap-2.5"><span className="mt-0.5"><SeverityMark level={report.severity} /></span><span className="text-body leading-snug font-semibold">{report.title}</span></span>
        <span className="mt-1.5 flex items-center gap-1.5 pl-7 text-small text-ink-2"><Users size={14} aria-hidden /><span className="tabular">{report.confirmCount}</span> neighbours confirmed it<ArrowRight size={15} aria-hidden className="ml-auto transition-transform duration-200 ease-out group-hover:translate-x-0.5" /></span>
      </EnterLink>
    </motion.div>
  )
}

export function Hero() {
  const { still, paused, setPaused } = useSite()
  const root = useRef<HTMLElement>(null)
  const status = useCommunity((s) => s.status)
  const reports = usePublicReports()
  const [turn, setTurn] = useState(0)
  const [project, setProject] = useState<Project | null>(null)
  const [width, setWidth] = useState(0)

  const sources = useMemo(() => pulseSources(reports, 9), [reports])
  const spots = useMemo(() => reports.filter(isOpen).map(spotOf), [reports])
  const report = sources.length ? sources[((turn % sources.length) + sources.length) % sources.length]! : null
  const beat = useMemo(() => (report ? spotOf(report) : status === 'error' ? null : undefined), [report, status])

  useEffect(() => {
    const measure = () => setWidth(root.current?.clientWidth ?? 0)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const title = SplitText.create('[data-hero-title]', { type: 'lines,words', mask: 'lines', linesClass: 'pb-[0.12em] -mb-[0.12em]' })
        gsap
          .timeline({ defaults: { ease: 'power3.out' } })
          .from(title.words, { yPercent: 105, duration: 0.85, stagger: 0.055 }, 0.1)
          .from('[data-hero-rest] > *', { y: 18, autoAlpha: 0, duration: 0.6, stagger: 0.08 }, 0.55)
        // The city drifts away more slowly than the words, as something further off would.
        gsap.to('[data-hero-city]', { yPercent: 14, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } })
        return () => title.revert()
      })
    },
    { scope: root },
  )

  const onProject = useCallback((next: Project) => setProject(() => next), [])
  /** Pressing the city starts the pulse of the open report nearest to the finger. */
  const press = ({ x, y }: { x: number; y: number }) => {
    if (!project || !sources.length) return
    const gap = (r: Report) => { const [px, py] = project(r.position); return Math.hypot(px - x, py - y) }
    const nearest = sources.reduce((a, b) => (gap(b) < gap(a) ? b : a))
    setTurn(sources.indexOf(nearest))
  }
  const at = report && project ? project(report.position) : null

  const controls = (
    <div className="flex shrink-0 items-center">
      <Tooltip content="Report before"><IconButton icon={ArrowLeft} label="Show the report before" onClick={() => setTurn((t) => t - 1)} className="max-sm:hidden" /></Tooltip>
      <Tooltip content={paused ? 'Play' : 'Pause'}><IconButton icon={paused ? Play : Pause} label={paused ? 'Play the movement on this page' : 'Pause the movement on this page'} aria-pressed={paused} onClick={() => setPaused(!paused)} className="motion-reduce:hidden" /></Tooltip>
      <Tooltip content="Next report"><IconButton icon={ArrowRight} label="Show the next report" onClick={() => setTurn((t) => t + 1)} /></Tooltip>
    </div>
  )

  return (
    <section ref={root} data-theme="dark" aria-label="Introduction" className={cn('relative isolate flex min-h-[max(100svh,44rem)] flex-col justify-end overflow-hidden bg-harbour text-ink', SKY)}>
      <div data-hero-city className="absolute inset-0 -z-10">
        <CityVeins className="absolute inset-0" camera={heroCamera} spots={spots} beat={beat} still={still} onBeatEnd={() => setTurn((t) => t + 1)} onProject={onProject} onPress={press} />
        <AnimatePresence mode="wait">{report && at && width > 0 && <BeatLabel key={report.id} report={report} at={at} width={width} />}</AnimatePresence>
      </div>
      {/* Water for the words to stand on. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-transparent from-[calc(var(--sky)-3.5rem-8vw)] via-harbour via-[calc(var(--sky)+1rem)] to-harbour lg:bg-linear-to-r lg:from-harbour lg:from-22% lg:via-harbour/75 lg:via-42% lg:to-transparent lg:to-64%" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-linear-to-t from-harbour to-transparent max-lg:hidden" />

      <div className="pointer-events-none mx-auto w-full max-w-[88rem] px-4 pt-(--sky) pb-10 *:pointer-events-auto sm:px-8 lg:pt-32 lg:pb-14">
        <div className="mb-5 flex min-h-12 items-center gap-2 lg:hidden">
          {report && (
            <>
              <EnterLink to={reportPath(report.id)} className="flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-sm">
                <span className="mt-0.5"><SeverityMark level={report.severity} /></span>
                <span className="min-w-0"><span className="block truncate text-body leading-snug font-semibold">{report.title}</span><span className="tabular block text-small text-ink-2">{report.confirmCount} neighbours confirmed it</span></span>
              </EnterLink>
              {controls}
            </>
          )}
        </div>
        <h1 data-hero-title className="max-w-[12.5ch] text-hero">Tell Karachi what’s broken. Watch it get fixed.</h1>
        <div data-hero-rest className="max-w-[33rem]">
          <p className="mt-6 text-lead text-ink-2 max-sm:mt-4">Photograph the flooded road, the dark street or the open manhole. AI works out who should fix it, that department gets it, and everyone can see what happens next.</p>
          <div className="mt-8 flex flex-wrap gap-3 max-sm:mt-6 max-sm:grid max-sm:grid-cols-2">
            <Button asChild size="lg" trailingIcon={ArrowRight} className="max-sm:col-span-2"><EnterLink to={wizardPath()}>Report a problem</EnterLink></Button>
            <Button asChild size="lg" variant="secondary" icon={Map} className="bg-harbour max-sm:gap-2 max-sm:px-2.5"><EnterLink to="/citizen/map"><span className="sm:hidden">City map</span><span className="max-sm:hidden">Open the city map</span></EnterLink></Button>
            <Button asChild size="lg" variant="ghost" icon={Play} className="-ml-4 max-sm:ml-0 max-sm:border max-sm:border-line-strong max-sm:gap-2 max-sm:bg-harbour max-sm:px-2.5 max-sm:text-ink"><Link to={demoPath}><span className="sm:hidden">3-minute demo</span><span className="max-sm:hidden">Watch the 3-minute demo</span></Link></Button>
          </div>
          {!isLive && <p className="mt-8 text-small text-ink-3">A demonstration. The roads are real, the people and reports are fictional.</p>}
        </div>
      </div>

      <div className="absolute right-6 bottom-8 max-lg:hidden">{report && controls}</div>
    </section>
  )
}
