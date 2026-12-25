import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ArrowRight } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cityData } from '@/data/source'
import { shareText } from '@/domain/performance'
import { cityToday, latestMoments, type CityToday, type Moment } from '@/domain/showcase'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { useNow } from '@/lib/time'
import { usePublicReports } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { reportPath, TimeAgo } from '../community/parts'
import { Reveal } from '../motion/Reveal'
import { Button, DemoTag, Skeleton, StatusRing } from '../ui'
import { Column, EnterLink, Part, useOnScreen } from './parts'
import { useSite } from './site'

/** A figure that counts up once, when it is first read. Screen readers get the figure itself. */
function Tally({ value, show = String }: { value: number; show?: (value: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const count = { at: 0 }
        const write = () => { if (ref.current) ref.current.textContent = show(Math.round(count.at)) }
        gsap.to(count, { at: value, duration: 1.4, ease: 'power3.out', onUpdate: write, scrollTrigger: { trigger: ref.current, start: 'top 88%', once: true, onEnter: write } })
      })
    },
    { dependencies: [value] },
  )
  return <><span ref={ref} aria-hidden className="tabular text-primary">{show(value)}</span><span className="sr-only">{show(value)}</span></>
}

const hours = (n: number) => (n < 48 ? `${n} ${n === 1 ? 'hour' : 'hours'}` : `${Math.round(n / 24)} days`)

const ROWS = 5
const EVERY = 3600

function useMomentWords() {
  const departments = useDirectory((s) => s.departments)
  const name = (id: string) => departments.find((d) => d.id === id)?.shortName ?? 'The department'
  return ({ report, event }: Moment): string => {
    const own = name(report.departmentId)
    if (event.passedTo) return `Passed on to ${name(event.passedTo)}`
    switch (event.status) {
      case 'submitted': return 'Just reported'
      case 'under_review': return `Waiting for ${own}`
      case 'assigned': return `${own} accepted it`
      case 'in_progress': return `${own} started work`
      case 'resolved': return `${own} says it is fixed`
      case 'confirmed': return 'The person who asked agrees it is fixed'
      default: return own
    }
  }
}

/** The latest steps across the city, moving on by themselves the way a live feed would. */
function JustIn() {
  const { still } = useSite()
  const reports = usePublicReports()
  const words = useMomentWords()
  const moments = useMemo(() => latestMoments(reports, 12), [reports])
  const box = useRef<HTMLDivElement>(null)
  const visible = useOnScreen(box)
  const [first, setFirst] = useState(0)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (still || held || !visible || moments.length <= ROWS) return
    const timer = setInterval(() => setFirst((n) => n + 1), EVERY)
    return () => clearInterval(timer)
  }, [still, held, visible, moments.length])
  const rows = Array.from({ length: Math.min(ROWS, moments.length) }, (_, i) => moments[(((i - first) % moments.length) + moments.length) % moments.length]!)
  return (
    <div ref={box} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div className="flex items-center justify-between gap-3 border-b border-line pb-3"><h3 className="text-h3">Just in</h3><DemoTag /></div>
      <ul className="relative h-[25.5rem] overflow-hidden">
        {!rows.length && Array.from({ length: ROWS }, (_, i) => <li key={i} className="py-4"><Skeleton className="h-12" /></li>)}
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map((m) => (
            <motion.li
              key={m.report.id}
              layout={!still}
              initial={{ opacity: 0, y: -40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: ease.out }}
              className="border-b border-line"
            >
              <EnterLink to={reportPath(m.report.id)} className="group flex h-20 items-center gap-3.5 rounded-sm">
                <StatusRing status={m.event.status} size={22} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body leading-snug font-semibold transition-colors duration-150 group-hover:text-primary">{m.report.title}</span>
                  <span className="block truncate text-small text-ink-2">{words(m)}, <TimeAgo at={m.event.at} className="lowercase" /></span>
                </span>
                <ArrowRight size={17} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
              </EnterLink>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  )
}

/** The state of the city as one sentence. Every number in it is counted from the reports and jobs behind the platform. */
export function RightNow() {
  const now = useNow()
  const reports = usePublicReports()
  const { history, loadHistory } = useOperations()
  const [told, setTold] = useState<CityToday | null>(null)
  useEffect(() => {
    // A visitor may not see the jobs behind the figures, so a server counts them. Without its answer the sentence is shorter.
    if (isLive) void cityData.loadToday().then(setTold, () => undefined)
    else void loadHistory()
  }, [loadHistory])
  const today = useMemo(() => told ?? cityToday(reports, history, now), [told, reports, history, now])
  const { fixHours, agreed } = today.month
  return (
    <Part label="Karachi right now">
      <Column className="grid grid-cols-1 gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <Reveal from="left">
            {reports.length > 0 && (
              <h2 className="text-title leading-[1.14]">
                <Tally value={today.open} /> problems are open in Karachi right now. Departments are working on <Tally value={today.working} /> of them.
                {fixHours !== null && agreed !== null && <> A typical repair takes <Tally value={Math.round(fixHours)} show={hours} />, and <Tally value={Math.round(agreed * 100)} show={(n) => shareText(n / 100)} /> of people agree the job was really done.</>}
              </h2>
            )}
          </Reveal>
          <Reveal from="below" className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild variant="secondary" trailingIcon={ArrowRight}><EnterLink to="/citizen/feed">Read the home feed</EnterLink></Button>
            <p className="text-small text-ink-3">{isLive ? 'Counted from the reports on this platform, and four weeks of repairs.' : 'Counted live from this demo’s own reports and its last four weeks of repairs.'}</p>
          </Reveal>
        </div>
        <Reveal from="right"><JustIn /></Reveal>
      </Column>
    </Part>
  )
}
