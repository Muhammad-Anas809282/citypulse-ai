import { ArrowRight, Inbox } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router'
import { UserText } from '@/components/community/UserText'
import { DeskGate, useDesk, type Job } from '@/components/department/Desk'
import { NextStep } from '@/components/department/NextStep'
import { JobFacts, JobTags, PriorityMark, PriorityReasons, StageBadge, TargetClock } from '@/components/department/parts'
import { jobPath, ordersPath } from '@/components/department/paths'
import { plural } from '@/components/department/words'
import { MediaGallery } from '@/components/media/MediaGallery'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Button, Card, DemoTag, EmptyState, Segmented, SeverityBadge } from '@/components/ui'
import { needsDecision, type Stage } from '@/domain/operations'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'

type Show = 'all' | Extract<Stage, 'new' | 'returned' | 'unassigned'>
const shows: { value: Show; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'returned', label: 'Sent back' },
  { value: 'unassigned', label: 'No officer' },
]

/** Wide enough to read a report beside the list. Narrower screens open it on its own page. */
const sideBySide = () => window.matchMedia('(min-width: 80rem)').matches

function Entry({ job, rank, open, onOpen }: { job: Job; rank: number; open: boolean; onOpen: () => void }) {
  const { report } = job
  return (
    <Link
      to={jobPath(report.id)}
      aria-current={open ? 'true' : undefined}
      onClick={(e) => { if (sideBySide() && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onOpen() } }}
      className={cn('flex items-start gap-3.5 rounded-lg border border-line bg-surface p-3.5 transition-[border-color,box-shadow,scale] duration-150 ease-out hover:border-primary active:scale-[0.99]', open && 'xl:border-primary xl:ring-1 xl:ring-primary')}
    >
      <PriorityMark score={job.priority.score} />
      <span className="min-w-0 flex-1">
        <span className="block text-h3 leading-snug font-semibold"><span className="sr-only">Number {rank}. </span>{report.title}</span>
        <JobFacts job={job} className="mt-0.5" />
        <span className="mt-2 flex flex-wrap items-center gap-2"><SeverityBadge level={report.severity} /><StageBadge stage={job.stage} /></span>
      </span>
      <TargetClock report={report} className="shrink-0 max-sm:hidden" />
    </Link>
  )
}

function Preview({ job }: { job: Job }) {
  const { report } = job
  return (
    <motion.div key={report.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: ease.out }} className="grid gap-4">
      <NextStep job={job} />
      <Card className="grid gap-5 sm:p-6">
        <div>
          <div className="flex items-start justify-between gap-4"><h2 className="text-h2">{report.title}</h2><Button asChild size="sm" variant="ghost" trailingIcon={ArrowRight} className="-mt-1 -mr-2"><Link to={jobPath(report.id)}>Open</Link></Button></div>
          <div className="mt-2"><JobTags job={job} /></div>
          <UserText className="mt-3 max-w-prose text-body text-ink-2">{report.body}</UserText>
          <MediaGallery media={report.media} title={report.title} className="mt-4" />
        </div>
        <div className="border-t border-line pt-5"><PriorityReasons priority={job.priority} /></div>
      </Card>
    </motion.div>
  )
}

function Screen() {
  const { jobs, department } = useDesk()
  const [params, setParams] = useSearchParams()
  const waiting = jobs.filter((j) => needsDecision(j.stage))
  const show = shows.find((s) => s.value === params.get('show'))?.value ?? 'all'
  const rows = waiting.filter((j) => show === 'all' || j.stage === show)
  const open = rows.find((j) => j.report.id === params.get('report')) ?? rows[0]
  const change = (next: { show?: Show; report?: string }) => {
    const p = new URLSearchParams()
    const value = next.show ?? show
    if (value !== 'all') p.set('show', value)
    if (next.report) p.set('report', next.report)
    setParams(p, { replace: true, preventScrollReset: true })
  }
  const count = (s: Show) => (s === 'all' ? waiting.length : waiting.filter((j) => j.stage === s).length)
  return (
    <>
      <PageHeader
        title="Incoming reports"
        description={waiting.length ? `${plural(waiting.length, 'report')} ${waiting.length === 1 ? 'needs' : 'need'} a decision from ${department.shortName}. The most urgent is first.` : `Nothing is waiting for ${department.shortName}.`}
        aside={<DemoTag />}
      />
      <div className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none]">
        <Segmented label="Show" options={shows.map((s) => ({ ...s, label: `${s.label} ${count(s.value)}` }))} value={show} onValueChange={(v) => change({ show: v })} />
      </div>
      {!rows.length ? (
        <Card><EmptyState icon={Inbox} title={waiting.length ? 'None of these right now' : 'You are up to date'} action={waiting.length ? <Button variant="secondary" onClick={() => change({ show: 'all' })}>Show all</Button> : <Button asChild trailingIcon={ArrowRight}><Link to={ordersPath}>See work under way</Link></Button>}>{waiting.length ? 'Other reports still need a decision.' : 'New reports land here within seconds of being sent.'}</EmptyState></Card>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <Reveal from="left">
            <ol className="grid gap-2.5">
              <AnimatePresence initial={false} mode="popLayout">
                {rows.map((j, i) => (
                  <motion.li key={j.report.id} layout="position" exit={{ opacity: 0, x: -24, transition: { duration: 0.16 } }} transition={{ duration: 0.28, ease: ease.out }}>
                    <Entry job={j} rank={i + 1} open={j === open} onOpen={() => change({ report: j.report.id })} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </Reveal>
          {open && <aside aria-label={open.report.title} className="max-xl:hidden xl:sticky xl:top-22"><Preview key={open.report.id} job={open} /></aside>}
        </div>
      )}
    </>
  )
}

export default function Queue() {
  return <DeskGate><Screen /></DeskGate>
}
