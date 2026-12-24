import { Bell } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { isHeld } from '@/domain/community'
import { deskAlerts } from '@/domain/operations'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/time'
import { useCommunity } from '@/store/community'
import { useDepartment, useOfficial } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { TimeAgo } from '../community/parts'
import { jobPath, queuePath } from '../department/paths'
import { alertIcon, alertTitle } from '../department/words'
import { Button, IconButton, Popover } from '../ui'

const DAY = 86_400_000

/** What happened at the desk: new reports, citizens' answers and targets that ran out. */
export function DeskBell() {
  const official = useOfficial()
  const department = useDepartment(official?.departmentId ?? '')
  const reports = useCommunity((s) => s.reports)
  const { seen, markSeen } = useOperations()
  const now = useNow()
  const [open, setOpen] = useState(false)
  const id = official?.departmentId
  const alerts = useMemo(() => (id ? deskAlerts(reports.filter((r) => r.departmentId === id && !isHeld(r)), now) : []), [reports, id, now])
  // What was new when the list opened stays marked until it closes.
  const [since, setSince] = useState(0)
  if (!official || !id) return null
  // Nobody has looked yet, so only today counts as new.
  const last = seen[id] ?? now - DAY
  const fresh = alerts.filter((a) => a.at > last).length
  const toggle = (on: boolean) => {
    if (on) {
      setSince(last)
      markSeen(id)
    }
    setOpen(on)
  }
  return (
    <div className="relative">
      <Popover
        label="Desk alerts"
        align="end"
        open={open}
        onOpenChange={toggle}
        className="flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col rounded-lg p-0"
        trigger={<IconButton icon={Bell} label={fresh ? `Desk alerts, ${fresh} new` : 'Desk alerts'} />}
      >
        <h2 className="px-4 py-3 text-h3">{department?.shortName} alerts</h2>
        <ul className="min-h-0 flex-1 overflow-y-auto border-y border-line p-1.5">
          {alerts.slice(0, 12).map((a) => {
            const Icon = alertIcon[a.kind]
            const isNew = a.at > since
            return (
              <li key={a.id}>
                <Link to={jobPath(a.report.id)} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-md p-2.5 transition-colors duration-150 hover:bg-hover">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-md', isNew ? 'bg-primary-soft text-primary-ink' : 'bg-sunken text-ink-3')}><Icon size={18} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('flex items-center gap-2 text-body leading-5', isNew && 'font-semibold')}>{alertTitle[a.kind]}{isNew && <span className="size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">New</span></span>}</span>
                    <span className="mt-0.5 line-clamp-2 block text-small text-ink-2">{a.report.title}{a.note && `. “${a.note}”`}</span>
                    <TimeAgo at={a.at} className="mt-0.5 block text-small text-ink-3" />
                  </span>
                </Link>
              </li>
            )
          })}
          {alerts.length === 0 && <li className="px-3 py-8 text-center text-body text-ink-2">Nothing in the past week.</li>}
        </ul>
        <div className="p-2"><Button asChild variant="ghost" className="w-full" onClick={() => setOpen(false)}><Link to={queuePath()}>Open the queue</Link></Button></div>
      </Popover>
      {fresh > 0 && <span aria-hidden className="tabular pointer-events-none absolute top-1 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-canvas bg-primary px-1 text-[0.625rem] leading-none font-bold text-on-primary">{fresh > 9 ? '9+' : fresh}</span>}
    </div>
  )
}
