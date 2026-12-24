import { ArrowRight, CircleCheck, Coffee, Inbox, RefreshCw } from 'lucide-react'
import { lazy, Suspense, useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { TimeAgo } from '@/components/community/parts'
import { DeadlineLine } from '@/components/department/DeadlineLine'
import { DeskGate, useDesk, useRecords } from '@/components/department/Desk'
import { JobRow, OfficerChip } from '@/components/department/parts'
import { jobPath, officersPath, ordersPath, queuePath } from '@/components/department/paths'
import { plural } from '@/components/department/words'
import { useInsights } from '@/components/explorer/useInsights'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { AiTag, Button, Card, CardHeader, DemoTag, EmptyState, SeverityMark, Skeleton } from '@/components/ui'
import { isOpen } from '@/domain/community'
import { needsDecision } from '@/domain/operations'
import { figuresOf, shareText, spanOf, steps } from '@/domain/performance'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { usePublicReports } from '@/store/community'
import { useDirectory } from '@/store/directory'

const FlowChart = lazy(() => import('@/components/department/charts').then((m) => ({ default: m.FlowChart })))

function Stat({ to, label, value, note, alarm }: { to: string; label: string; value: ReactNode; note: ReactNode; alarm?: boolean }) {
  return (
    <Card interactive className="group relative">
      <p className="flex items-center justify-between gap-2 text-small text-ink-2"><Link to={to} className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus">{label}</Link><ArrowRight size={15} aria-hidden className="text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" /></p>
      <div className={cn('display-face tabular mt-1 text-[2.25rem] leading-tight tracking-[-0.03em]', alarm && 'text-critical-ink')}>{value}</div>
      <p className="mt-0.5 text-small text-ink-3">{note}</p>
    </Card>
  )
}

/** What the AI sees across the city that this department can do something about. */
function Notices() {
  const { department, districts, signals, jobs, now } = useDesk()
  const reports = usePublicReports()
  const departments = useDirectory((s) => s.departments)
  const state = useInsights({ reports, signals, districts, departments, now })
  const own = new Map(jobs.map((j) => [j.report.id, j]))
  const items = state.items.filter((i) => i.reportIds.some((id) => own.has(id)) && (!i.id.startsWith('late-') || i.id === `late-${department.id}`)).slice(0, 2)
  return (
    <Card>
      <CardHeader title="What the AI notices" action={<AiTag />} className="mb-2" />
      {state.status === 'error' ? <div className="py-2"><p className="text-body text-ink-2">The reading did not arrive.</p><Button size="sm" variant="secondary" icon={RefreshCw} className="mt-2" onClick={state.retry}>Try again</Button></div>
        : state.status === 'reading' && !items.length ? <div role="status" aria-label="Reading the city" className="grid gap-3 py-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="w-full" /><Skeleton className="w-2/3" /></div>
        : !items.length ? <p className="py-2 text-body text-ink-2">Nothing unusual in your reports right now.</p>
        : (
          <ul className="divide-y divide-line">
            {items.map((i) => {
              const [first] = i.reportIds.filter((id) => own.has(id))
              return (
                <li key={i.id} className="flex gap-3 py-3.5 last:pb-0">
                  <SeverityMark level={i.level} />
                  <div className="min-w-0">
                    <h3 className="text-body leading-snug font-semibold">{i.title}</h3>
                    <p className="mt-0.5 text-small text-ink-2">{i.body}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-small"><span className="text-ink-3">{Math.round(i.confidence * 100)}% sure</span>{first && <Link to={jobPath(first)} className="rounded-sm font-semibold text-primary underline-offset-3 hover:underline">Open {first}</Link>}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
    </Card>
  )
}

function OnTheGround() {
  const { jobs, officers } = useDesk()
  const active = jobs.filter((j) => j.stage === 'on_site' && j.officer)
  const onShift = officers.filter((o) => o.onShift).length
  return (
    <Card>
      <CardHeader title="On the ground" description={`${onShift} of ${officers.length} officers on shift`} action={<Button asChild size="sm" variant="ghost" trailingIcon={ArrowRight} className="-mt-1 -mr-2"><Link to={officersPath()}>All officers</Link></Button>} className="mb-1" />
      {active.length === 0 ? <p className="flex items-center gap-2 py-3 text-body text-ink-2"><Coffee size={18} aria-hidden className="text-ink-3" />No crew is on site right now.</p> : (
        <ul className="divide-y divide-line">
          {active.map((j) => {
            const word = j.order?.log.findLast((l) => l.by === j.officer!.name)
            return (
              <li key={j.report.id} className="py-3.5 last:pb-0">
                <OfficerChip officer={j.officer!} detail={<>{j.report.area}{word && <>, <TimeAgo at={word.at} className="lowercase" /></>}</>} />
                <p className="mt-1.5 text-small text-ink-2">{word ? `“${word.body}”` : 'No message from the site yet.'} <Link to={jobPath(j.report.id)} className="rounded-sm font-semibold text-primary underline-offset-3 hover:underline">{j.report.title}</Link></p>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function Screen() {
  const { jobs, department, now } = useDesk()
  const { records, ready } = useRecords()
  const open = jobs.filter((j) => isOpen(j.report))
  const deciding = jobs.filter((j) => needsDecision(j.stage))
  const late = open.filter((j) => j.late)
  const answers = jobs.filter((j) => j.stage === 'waiting').length
  const [week, before, month] = useMemo(() => [figuresOf(records, spanOf(now, 7)), figuresOf(records, spanOf(now, 7, 1)), figuresOf(records, spanOf(now, 28))], [records, now])
  const days = useMemo(() => steps(records, now, 14, 1), [records, now])
  const wait = <Skeleton className="my-2 h-7 w-16" />
  const change = week.fixed - before.fixed
  return (
    <>
      <PageHeader
        title={`${department.shortName} today`}
        description={`${plural(open.length, 'open report')}. ${deciding.length ? `${deciding.length} ${deciding.length === 1 ? 'needs' : 'need'} a decision from you.` : 'Nothing is waiting for a decision.'}`}
        aside={<DemoTag />}
      />
      <Reveal stagger className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat to={queuePath()} label="Need a decision" value={deciding.length} note={`${jobs.filter((j) => j.stage === 'new').length} new, ${jobs.filter((j) => j.stage === 'returned').length} sent back`} />
        <Stat to={`${ordersPath}?late=1`} label="Past target" value={late.length} alarm={late.length > 0} note={late.length ? `of ${open.length} open` : 'Everything is on time'} />
        <Stat to="/department/analytics" label="Fixed this week" value={ready ? week.fixed : wait} note={ready ? (change === 0 ? 'Same as last week' : `${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than last week`) : 'Counting'} />
        <Stat to="/department/analytics" label="Citizens who agree" value={ready ? shareText(month.agreed) : wait} note={answers ? `${plural(answers, 'answer')} still to come` : 'Over the past 4 weeks'} />
      </Reveal>

      <div className="mt-6 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <Reveal from="left">
            <Card padded={false} className="overflow-hidden">
              <div className="flex items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-5"><div><h2 className="text-h2">Needs you first</h2><p className="text-small text-ink-3">Ranked by the {!isLive && 'simulated '}AI priority score.</p></div>{deciding.length > 0 && <Button asChild size="sm" variant="secondary" trailingIcon={ArrowRight}><Link to={queuePath()}>Open the queue</Link></Button>}</div>
              {deciding.length ? <ul className="divide-y divide-line border-t border-line">{deciding.slice(0, 5).map((j) => <JobRow key={j.report.id} job={j} />)}</ul> : <EmptyState icon={open.length ? CircleCheck : Inbox} title="You are up to date">New reports land here within seconds of being sent.</EmptyState>}
            </Card>
          </Reveal>
          <Reveal from="below">
            <Card><CardHeader title="When targets run out" description="Every open report, by the time that is left. Press one to open it." /><DeadlineLine /></Card>
          </Reveal>
        </div>
        <Reveal from="right" stagger className="grid min-w-0 grid-cols-1 gap-5">
          <Notices />
          <OnTheGround />
        </Reveal>
      </div>
      <Reveal from="below" className="mt-5">
        <Card><CardHeader title="Last 14 days" description="Reports that came in each day, beside repairs" />{ready ? <Suspense fallback={<Skeleton className="h-50 w-full" />}><FlowChart points={days} height={172} label="Reports received and fixed on each of the last 14 days" /></Suspense> : <Skeleton className="h-50 w-full" />}</Card>
      </Reveal>
    </>
  )
}

export default function Overview() {
  return <DeskGate><Screen /></DeskGate>
}
