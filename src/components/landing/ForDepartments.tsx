import { ArrowRight, Check } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { askRisks } from '@/data/ai/readings/risks'
import { isOpen } from '@/domain/community'
import { byPriority, noReading, priorityOf } from '@/domain/priority'
import { targetState } from '@/domain/report'
import { duration, useNow } from '@/lib/time'
import { cn } from '@/lib/cn'
import { useReading } from '@/lib/useReading'
import { useCity } from '@/store/city'
import { usePublicReports } from '@/store/community'
import { PriorityMark } from '../department/parts'
import { lateText } from '../department/words'
import { queuePath } from '../department/paths'
import { Reveal } from '../motion/Reveal'
import { AiTag, Button, SeverityBadge, Skeleton } from '../ui'
import { Column, Part, useDemoDoor } from './parts'
import { isLive } from '@/lib/mode'

const DEPARTMENT = 'kwsc'

/** The real top of one department's queue, by the rules in force. Pressing a row opens that desk. */
function Queue() {
  const now = useNow()
  const reports = usePublicReports()
  const { signals, load } = useCity()
  const door = useDemoDoor()
  useEffect(() => {
    void load()
  }, [load])
  const open = useMemo(() => reports.filter((r) => r.departmentId === DEPARTMENT && isOpen(r)), [reports])
  const { value: risks, status } = useReading(() => askRisks(open, signals), [open, signals])
  const jobs = useMemo(() => open.map((report) => ({ report, priority: priorityOf(report, risks?.get(report.id) ?? noReading, now) })).sort(byPriority).slice(0, 5), [open, risks, now])
  if (!jobs.length) return <Skeleton className="h-[30rem] rounded-xl" />
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4"><h3 className="text-h3">What KWSC should do next</h3>{status === 'error' ? <span className="text-small text-ink-3">Sorted without the AI</span> : <AiTag>Simulated AI score</AiTag>}</div>
      <ol className="divide-y divide-line">
        {jobs.map(({ report, priority }) => {
          const target = targetState(report, now)
          return (
            <li key={report.id}>
              <button type="button" onClick={() => door.department(report.status === 'under_review' ? queuePath(report.id) : `/department/work-orders/${report.id}`)} className="group flex w-full items-center gap-4 px-5 py-3.5 text-left -outline-offset-3 transition-colors duration-150 hover:bg-hover">
                <PriorityMark score={priority.score} />
                <span className="min-w-0 flex-1"><span className="block truncate text-body font-semibold group-hover:text-primary">{report.title}</span><span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ink-2"><SeverityBadge level={report.severity} />{report.area}</span></span>
                <span className={cn('tabular shrink-0 text-right text-small font-semibold max-sm:hidden', target.kind === 'late' ? 'text-critical-ink' : 'text-ink-2')}>{target.kind === 'late' ? lateText(target.by) : target.kind === 'running' ? `${duration(target.by)} left` : ''}</span>
                <ArrowRight size={17} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const gains = [
  'One report in place of two hundred phone calls about the same pipe.',
  'A queue sorted by danger, people affected and time left, with the reasons written beside every score.',
  'Boundaries on a map, so a report reaches the office that can really act on it.',
  'Photos of the repair, and the citizen’s own word that it worked.',
  'Figures on speed and quality that nobody has to argue about.',
]

export function ForDepartments() {
  const door = useDemoDoor()
  return (
    <Part id="departments" label="For departments" className="bg-sunken">
      <Column className="grid grid-cols-1 items-center gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Reveal from="left" className="max-lg:order-2"><Queue /></Reveal>
        <div>
          <Reveal from="right">
            <h2 className="text-title">For the departments that answer</h2>
            <p className="mt-5 max-w-[34rem] text-lead text-ink-2">Crews already know the city. What they need is the right job at the top of the list, and a way to show it was done.</p>
          </Reveal>
          <Reveal stagger from="right" className="mt-8 grid gap-3.5">{gains.map((g) => <p key={g} className="flex max-w-lg items-start gap-3 text-body"><Check size={19} strokeWidth={2.6} aria-hidden className="mt-0.5 shrink-0 text-primary" />{g}</p>)}</Reveal>
          {!isLive && <Reveal from="below" className="mt-9 flex flex-wrap gap-3">
            <Button size="lg" trailingIcon={ArrowRight} onClick={() => door.department()}>Open the KWSC desk</Button>
            <Button size="lg" variant="ghost" onClick={door.admin}>See the administration</Button>
          </Reveal>}
        </div>
      </Column>
    </Part>
  )
}
