import { Check } from 'lucide-react'
import { motion } from 'motion/react'
import { awaitsAuthor, statusMeta, stepsAhead, targetText } from '@/domain/report'
import type { Report, ReportStatus, StatusEvent } from '@/domain/types'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { useDirectory } from '@/store/directory'
import { useViewerId } from '@/store/session'
import { TimeAgo, useIdentity } from '../community/parts'
import { BeforeAfter } from '../media/BeforeAfter'
import { MediaImage } from '../media/MediaImage'
import { StatusRing } from '../ui'

function useActorName(report: Report) {
  const departments = useDirectory((s) => s.departments)
  const viewerId = useViewerId()
  const author = useIdentity(report.authorId)
  return (event: StatusEvent) => {
    if (event.by === 'citizen') return report.authorId === viewerId ? 'You' : author.name
    if (event.by === 'ai') return isLive ? 'AI check' : 'Simulated AI check'
    if (event.by === 'moderator') return 'CityPulse moderator'
    return departments.find((d) => d.id === event.by)?.shortName ?? 'The department'
  }
}

/** A citizen can only put a report back to "assigned" by saying the fix did not work. */
const titleOf = (event: StatusEvent, office: (id: string) => string) =>
  event.passedTo ? `Passed to ${office(event.passedTo)}` : event.by === 'citizen' && event.status === 'assigned' ? 'Sent back' : statusMeta[event.status].label

/** Proof of a repair. Side by side when there is a photo from before. */
export function ResolvedEvidence({ report, event, className }: { report: Report; event: StatusEvent; className?: string }) {
  const after = event.media?.[0]
  if (!after) return null
  const before = report.media.find((m) => m.source === 'upload' || !m.fixed)
  return before ? <BeforeAfter before={before} after={after} className={className} /> : <div className={cn('aspect-8/5 overflow-hidden rounded-md', className)}><MediaImage media={after} /></div>
}

/** Steps already passed get a tick, and so does sending, which is done the moment it happens. The current one shows how far the report has come. */
const Marker = ({ status, passed, size }: { status: ReportStatus; passed: boolean; size: number }) =>
  passed ? <span style={{ width: size, height: size }} className="grid place-items-center rounded-full bg-primary text-on-primary"><Check size={size * 0.58} strokeWidth={3.5} aria-hidden /></span> : <StatusRing status={status} size={size} />

function Ahead({ status, report }: { status: ReportStatus; report: Report }) {
  return (
    <>
      <p className="font-semibold text-ink-2">{statusMeta[status].label}</p>
      <p className="text-small text-ink-3">{statusMeta[status].meaning}{status === 'resolved' && ` Demo target: ${targetText(report.severity)} from sending.`}</p>
    </>
  )
}

/**
 * The life of one report. The line fills as it moves, matching the status ring used everywhere
 * else. `brief` leaves out notes and evidence, for the side of a page.
 */
export function Timeline({ report, brief, evidenceElsewhere }: { report: Report; brief?: boolean; /** The page already shows the latest proof. */ evidenceElsewhere?: boolean }) {
  const actor = useActorName(report)
  const departments = useDirectory((s) => s.departments)
  const office = (id: string) => departments.find((d) => d.id === id)?.shortName ?? 'another department'
  const ahead = stepsAhead(report.status)
  const size = brief ? 20 : 28
  const row = cn('relative grid', brief ? 'grid-cols-[20px_1fr] gap-x-3 pb-4 last:pb-0' : 'grid-cols-[28px_1fr] gap-x-4 pb-7 last:pb-0')
  const line = cn('absolute bottom-0 w-0.5', brief ? 'top-6 left-[9px]' : 'top-8.5 left-[13px]')
  return (
    <ol aria-live="polite" className="text-body">
      {report.history.map((event, i) => {
        const last = i === report.history.length - 1
        return (
          <motion.li key={event.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: ease.out }} aria-current={last ? 'step' : undefined} className={row}>
            {!last && <motion.span aria-hidden initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.5, ease: [0.77, 0, 0.175, 1] }} className={cn(line, 'origin-top bg-primary')} />}
            {last && ahead.length > 0 && <span aria-hidden className={cn(line, 'bg-[linear-gradient(var(--line-strong)_50%,transparent_50%)] bg-size-[2px_8px] opacity-60')} />}
            <span className="relative mt-0.5"><Marker status={event.status} passed={!last || event.status === 'submitted'} size={size} /></span>
            <div className="min-w-0">
              <p className={cn('leading-6', last ? 'font-semibold' : 'font-medium', last && !brief && 'display-face text-h3')}>{titleOf(event, office)}</p>
              <p className="text-small text-ink-3">{actor(event)}, <TimeAgo at={event.at} className="lowercase" /></p>
              {!brief && event.note && <p className="mt-1.5 max-w-prose text-ink-2">{event.note}</p>}
              {!brief && !(last && awaitsAuthor(report) && evidenceElsewhere) && <ResolvedEvidence report={report} event={event} className="mt-3 max-w-lg" />}
            </div>
          </motion.li>
        )
      })}
      {(brief ? ahead.slice(0, 1) : ahead).map((status, i, all) => (
        <li key={status} className={row}>
          {i < all.length - 1 && <span aria-hidden className={cn(line, 'bg-[linear-gradient(var(--line-strong)_50%,transparent_50%)] bg-size-[2px_8px] opacity-60')} />}
          <span className="relative mt-0.5"><StatusRing status="submitted" size={size} /></span>
          <div className="min-w-0">{brief ? <p className="text-small leading-6 text-ink-3">Next: {statusMeta[status].label.toLowerCase()}</p> : <Ahead status={status} report={report} />}</div>
        </li>
      ))}
    </ol>
  )
}

const stages: ReportStatus[] = ['submitted', 'under_review', 'assigned', 'in_progress', 'resolved']

/** The same journey in one line, for lists. */
export function StageBar({ status }: { status: ReportStatus }) {
  const at = status === 'confirmed' ? stages.length : status === 'rejected' ? 0 : stages.indexOf(status) + 1
  return (
    <span role="img" aria-label={status === 'rejected' ? 'Not accepted' : `Step ${Math.min(at, stages.length)} of ${stages.length}`} className="flex w-full gap-1">
      {stages.map((s, i) => (
        <span key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
          <span className={cn('block size-full origin-left rounded-full transition-transform duration-500 ease-out', status === 'resolved' || status === 'confirmed' ? 'bg-success' : 'bg-primary')} style={{ transform: `scaleX(${i < at ? 1 : 0})` }} />
        </span>
      ))}
    </span>
  )
}
