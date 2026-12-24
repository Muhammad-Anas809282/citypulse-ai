import { Building2, MapPin, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { isOpen } from '@/domain/community'
import type { Officer, Stage } from '@/domain/operations'
import { priorityPoints, type Priority } from '@/domain/priority'
import { targetHours, targetState } from '@/domain/report'
import type { Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { duration } from '@/lib/time'
import { TimeAgo } from '../community/parts'
import { useCategory } from '@/store/directory'
import { AiTag, Avatar, Badge, categoryIcon, SeverityBadge } from '../ui'
import { useDesk, type Job } from './Desk'
import { jobPath, officersPath } from './paths'
import { bandText, factorText, lateText, stageText } from './words'

const markSizes = { sm: ['size-10', 'text-body'], md: ['size-12', 'text-[1.125rem]'], lg: ['size-18', 'text-[1.875rem] tracking-[-0.03em]'] } as const

/** The AI's priority score. Pink, like everything a model produced. The bar under it fills with the score. */
export function PriorityMark({ score, size = 'md', className }: { score: number; size?: keyof typeof markSizes; className?: string }) {
  const [box, text] = markSizes[size]
  return (
    <span role="img" aria-label={`AI priority ${score} of 100`} className={cn('relative grid shrink-0 place-items-center rounded-md bg-ai-soft pb-1 text-ai-ink', box, className)}>
      <span aria-hidden className={cn('display-face tabular leading-none', text)}>{score}</span>
      <span aria-hidden className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-ai/20"><span className="block size-full origin-left rounded-full bg-ai transition-transform duration-500 ease-out" style={{ transform: `scaleX(${score / 100})` }} /></span>
    </span>
  )
}

/** Why a report has its score: each reason, what it says, and what it added. */
export function PriorityReasons({ priority }: { priority: Priority }) {
  const most = Math.max(...Object.values(priorityPoints))
  return (
    <section aria-label="Priority">
      <div className="flex items-start gap-4">
        <PriorityMark score={priority.score} size="lg" />
        <div className="min-w-0 pt-0.5"><AiTag>Simulated AI score</AiTag><p className="mt-1.5 text-h3 font-semibold">{bandText[priority.band]}</p></div>
      </div>
      <ul className="mt-4 grid gap-3">
        {priority.factors.map((f) => (
          <li key={f.id}>
            <p className="flex items-baseline justify-between gap-3 text-small"><span className="font-semibold">{f.read && <Sparkles size={13} aria-label="Read by the AI" className="mr-1 inline-block -translate-y-px text-ai" />}{factorText[f.id]}</span><span className="tabular text-ink-2">+{f.points}</span></p>
            <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-sunken" style={{ width: `${(f.most / most) * 100}%` }}><span className="block h-full rounded-full bg-ai" style={{ width: `${(f.points / f.most) * 100}%` }} /></span>
            <p className="mt-1 text-small text-ink-2">{f.why}.</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function StageBadge({ stage }: { stage: Stage }) {
  const { label, icon, tone } = stageText[stage]
  return <Badge tone={tone} icon={icon}>{label}</Badge>
}

/** Stage, severity and kind of problem. The public status is left out, because the stage says more. */
export function JobTags({ job }: { job: Job }) {
  const category = useCategory(job.report.category)
  const Icon = categoryIcon[job.report.category]
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <StageBadge stage={job.stage} /><SeverityBadge level={job.report.severity} />
      <span className="inline-flex items-center gap-1.5 text-small text-ink-2"><Icon size={15} aria-hidden className="text-ink-3" />{category?.label}</span>
    </div>
  )
}

/** How much of the target time is gone. Red only once it has run out. */
export function TargetClock({ report, className }: { report: Report; className?: string }) {
  const { now } = useDesk()
  const state = targetState(report, now)
  const late = state.kind === 'late'
  if (!isOpen(report)) return <p className={cn('text-small text-ink-3', className)}>{state.kind === 'fixed' ? `Fixed in ${duration(state.took)}` : 'No longer open'}</p>
  const used = late ? 1 : Math.min(1, (now - report.createdAt) / (targetHours[report.severity] * 3_600_000))
  return (
    <div className={cn('w-26', className)}>
      <p className={cn('text-small whitespace-nowrap', late ? 'font-semibold text-critical-ink' : 'text-ink-2')}>{late ? lateText(state.by) : state.kind === 'running' ? `${duration(state.by)} left` : ''}</p>
      <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-line"><span className={cn('block h-full rounded-full', late ? 'bg-critical' : 'bg-primary')} style={{ width: `${used * 100}%` }} /></span>
    </div>
  )
}

export function OfficerChip({ officer, detail, link = true }: { officer: Officer; detail?: ReactNode; link?: boolean }) {
  return (
    <span className="relative flex min-w-0 items-center gap-2.5 pointer-coarse:min-h-11">
      <Avatar name={officer.name} size="sm" />
      <span className="min-w-0 leading-tight">
        {link ? <Link to={officersPath(officer.id)} className="block truncate rounded-sm text-body font-semibold after:absolute after:inset-0 hover:text-primary">{officer.name}</Link> : <span className="block truncate text-body font-semibold">{officer.name}</span>}
        <span className="block truncate text-small text-ink-3">{detail ?? officer.post}</span>
      </span>
    </span>
  )
}

/** The facts every list shows about a job, in the same order everywhere. */
export function JobFacts({ job, className }: { job: Job; className?: string }) {
  const { report, zone } = job
  return (
    <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 text-small text-ink-3', className)}>
      <span className="tabular">{report.id}</span>
      <span className="flex items-center gap-1"><MapPin size={13} aria-hidden />{report.area}</span>
      {zone && <span className="flex items-center gap-1"><Building2 size={13} aria-hidden />{zone.name}</span>}
      <TimeAgo at={report.createdAt} />
    </p>
  )
}

/** One job in a list. The whole row opens it. */
export function JobRow({ job, aside, officer = true }: { job: Job; aside?: ReactNode; officer?: boolean }) {
  const { report, stage } = job
  return (
    <li className="group relative flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-hover/50 sm:px-5">
      <PriorityMark score={job.priority.score} />
      <div className="min-w-0 flex-1">
        <h3 className="text-h3 leading-snug"><Link to={jobPath(report.id)} className="transition-colors duration-150 group-hover:text-primary after:absolute after:inset-0">{report.title}</Link></h3>
        <JobFacts job={job} className="mt-0.5" />
        <div className="mt-2 flex flex-wrap items-center gap-2"><SeverityBadge level={report.severity} /><StageBadge stage={stage} />{officer && job.officer && <span className="text-small text-ink-2">{job.officer.name}</span>}</div>
      </div>
      <TargetClock report={report} className="max-sm:hidden" />
      {aside && <div className="relative">{aside}</div>}
    </li>
  )
}

/** A small card for the board. */
export function JobCard({ job }: { job: Job }) {
  const { report, officer, stage } = job
  const Icon = categoryIcon[report.category]
  return (
    <article className="group relative rounded-md border border-line bg-surface p-3.5 transition-[border-color,box-shadow] duration-150 hover:border-primary hover:shadow-card has-focus-visible:border-primary">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-body leading-snug font-semibold"><Link to={jobPath(report.id)} className="outline-none after:absolute after:inset-0">{report.title}</Link></h3>
          <p className="mt-0.5 text-small text-ink-3"><span className="tabular">{report.id}</span>, {report.area}</p>
        </div>
        <PriorityMark score={job.priority.score} size="sm" />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2"><SeverityBadge level={report.severity} />{stage === 'returned' ? <StageBadge stage={stage} /> : <Icon size={16} aria-hidden className="text-ink-3" />}</div>
      <div className="mt-3 grid gap-2.5 border-t border-line pt-3">
        {officer ? <span className="flex min-w-0 items-center gap-2 text-small font-semibold"><Avatar name={officer.name} size="sm" /><span className="truncate">{stage === 'returned' && 'Last: '}{officer.name}</span></span> : <span className="text-small text-ink-3">Nobody yet</span>}
        <TargetClock report={report} className="w-full" />
      </div>
    </article>
  )
}
