import { BadgeCheck, BellRing, CalendarClock, CheckCheck, CircleSlash, HardHat, Send, Split, UserRoundPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { checklists } from '@/config/work'
import { usualNotes } from '@/data/lifecycle'
import { cn } from '@/lib/cn'
import { duration, timeAgo } from '@/lib/time'
import { useOperations } from '@/store/operations'
import { toast } from '@/store/toast'
import { useIdentity } from '../community/parts'
import { ResolvedEvidence } from '../report/Timeline'
import { Button, Card, Checkbox, Progress } from '../ui'
import { useDesk, type Job } from './Desk'
import { AssignDialog, DeclineDialog, FinishDialog, PassDialog } from './dialogs'
import { OfficerChip } from './parts'
import { visitText } from './words'

type Open = 'assign' | 'pass' | 'decline' | 'finish' | null

/** An answer from the citizen in their own words. */
export const Quote = ({ children }: { children: ReactNode }) => <blockquote className="mt-3 max-w-prose rounded-md bg-sunken px-3.5 py-3 text-body">{children}</blockquote>

/** Steps on site. Ticking them is the crew's progress report. */
function Checklist({ job }: { job: Job }) {
  const tick = useOperations((s) => s.tick)
  const steps = checklists[job.report.category]
  const done = job.order?.done ?? []
  const count = steps.filter((s) => done.includes(s.id)).length
  return (
    <div className="mt-4">
      <Progress label={`${count} of ${steps.length} steps done`} value={(count / steps.length) * 100} />
      <div className="mt-2 grid gap-x-6 sm:grid-cols-2">{steps.map((s) => <Checkbox key={s.id} label={s.label} checked={done.includes(s.id)} onCheckedChange={(on) => tick(job.report.id, s.id, on)} />)}</div>
    </div>
  )
}

function Waiting({ job }: { job: Job }) {
  const { now } = useDesk()
  const remind = useOperations((s) => s.remind)
  const { name } = useIdentity(job.report.authorId)
  const event = job.report.history.findLast((e) => e.status === 'resolved')
  const asked = job.order?.remindedAt
  // One reminder a day is a question. More is a nuisance.
  const again = !asked || now - asked > 86_400_000
  return (
    <>
      <h2 className="text-h2">Waiting for {name}</h2>
      <p className="mt-1 max-w-prose text-body text-ink-2">You said it was fixed {event ? timeAgo(event.at, now).toLowerCase() : 'earlier'}. It closes when they agree, or comes back with a reason.</p>
      {event && <ResolvedEvidence report={job.report} event={event} className="mt-4 max-w-lg" />}
      {event?.note && <p className="mt-3 max-w-prose text-body text-ink-2">{event.note}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" icon={BellRing} disabled={!again} onClick={() => { remind(job.report.id); toast.success('Reminder sent', `${name} has been asked for an answer.`) }}>Ask for an answer</Button>
        {asked && <span className="text-small text-ink-3">Last asked {timeAgo(asked, now).toLowerCase()}</span>}
      </div>
    </>
  )
}

/** The one thing this job needs next. Everything else on the page is there to help decide it. */
export function NextStep({ job }: { job: Job }) {
  const { report, order, officer, stage } = job
  const { now, department } = useDesk()
  const start = useOperations((s) => s.start)
  const { name } = useIdentity(report.authorId)
  const [open, setOpen] = useState<Open>(null)
  const dialog = (which: Exclude<Open, null>) => ({ job, open: open === which, onOpenChange: (on: boolean) => setOpen(on ? which : null) })
  const last = report.history.at(-1)
  const actions = 'mt-5 flex flex-wrap gap-2'
  const pass = <Button variant="secondary" icon={Split} onClick={() => setOpen('pass')}>Pass it on</Button>

  const body = (() => {
    switch (stage) {
      case 'new': return (
        <>
          <h2 className="text-h2">Is this yours to fix?</h2>
          <p className="mt-1 max-w-prose text-body text-ink-2">{last?.passedTo === department.id ? 'Another department passed this to you.' : 'Accept it, pass it to the right department, or say why nobody can take it.'}</p>
          {last?.passedTo === department.id && last.note && <Quote>{last.note}</Quote>}
          <div className={actions}>
            <Button icon={Send} onClick={() => setOpen('assign')}>Accept and send a crew</Button>
            {pass}
            <Button variant="ghost" icon={CircleSlash} onClick={() => setOpen('decline')}>Do not accept</Button>
          </div>
        </>
      )
      case 'returned': return (
        <>
          <h2 className="text-h2">{name} says it is not fixed</h2>
          {last?.note && <Quote>{last.note}</Quote>}
          <div className={actions}><Button icon={Send} onClick={() => setOpen('assign')}>Send a crew back</Button>{pass}</div>
        </>
      )
      case 'unassigned': return (
        <>
          <h2 className="text-h2">Nobody has this job yet</h2>
          <p className="mt-1 max-w-prose text-body text-ink-2">You accepted it. The target keeps running until a crew has fixed it.</p>
          <div className={actions}><Button icon={UserRoundPlus} onClick={() => setOpen('assign')}>Choose an officer</Button>{pass}</div>
        </>
      )
      case 'planned': return (
        <>
          <h2 className="text-h2">A crew is on its way</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-3">
            {officer && <OfficerChip officer={officer} />}
            {order?.plannedFor && <p className="flex items-center gap-2 text-body"><CalendarClock size={18} aria-hidden className="text-ink-3" />{order.plannedFor <= now ? 'As soon as possible' : visitText(order.plannedFor, now)}</p>}
          </div>
          {order?.instructions && <Quote>{order.instructions}</Quote>}
          <div className={actions}>
            <Button icon={HardHat} onClick={() => start(report.id, usualNotes[report.category].in_progress) && toast.success('Work has started', 'The citizen has been told.')}>Crew is on site</Button>
            <Button variant="secondary" onClick={() => setOpen('assign')}>Change the visit</Button>
          </div>
        </>
      )
      case 'on_site': return (
        <>
          <h2 className="text-h2">Work is under way</h2>
          {officer ? <div className="mt-3"><OfficerChip officer={officer} /></div> : <p className="mt-1 text-body text-ink-2">No officer is named on this job.</p>}
          <Checklist job={job} />
          <div className={actions}>
            <Button icon={BadgeCheck} onClick={() => setOpen('finish')}>Show that it is fixed</Button>
            <Button variant="secondary" icon={UserRoundPlus} onClick={() => setOpen('assign')}>{officer ? 'Change officer' : 'Choose an officer'}</Button>
          </div>
        </>
      )
      case 'waiting': return <Waiting job={job} />
      case 'closed': {
        const fixed = report.history.findLast((e) => e.status === 'resolved')
        return (
          <>
            <h2 className="flex items-center gap-2 text-h2"><CheckCheck size={22} aria-hidden className="text-success" />Closed, and {name} agrees</h2>
            <p className="mt-1 max-w-prose text-body text-ink-2">{fixed && `Fixed ${duration(fixed.at - report.createdAt)} after it was reported.`}</p>
            {last?.note && <Quote>{last.note}</Quote>}
            {fixed && <ResolvedEvidence report={report} event={fixed} className="mt-4 max-w-lg" />}
          </>
        )
      }
      case 'declined': return <><h2 className="text-h2">This report was not accepted</h2>{last?.note && <Quote>{last.note}</Quote>}</>
    }
  })()

  const waits = stage === 'new' || stage === 'returned' || stage === 'unassigned'
  return (
    <Card className={cn('sm:p-6', waits && 'border-primary')}>
      <section aria-label="Next step" aria-live="polite">{body}</section>
      <AssignDialog {...dialog('assign')} />
      <PassDialog {...dialog('pass')} />
      <DeclineDialog {...dialog('decline')} />
      <FinishDialog {...dialog('finish')} />
    </Card>
  )
}
