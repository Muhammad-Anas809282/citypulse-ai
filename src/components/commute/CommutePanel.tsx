import { ArrowRight, BellOff, BellRing, CircleCheck, Ellipsis, LogIn, Pencil, Route, Trash2, Waves } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { checkCommutes } from '@/app/commuteWatch'
import { signInDemo } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { commuteIcon, modeText } from '@/config/travel'
import { commuteAlert } from '@/data/commuteAlerts'
import { formatMinutes, nextDeparture, shortPlace, worryOf, type Commute, type CommuteCheck, type Weekday } from '@/domain/commute'
import { cn } from '@/lib/cn'
import { isToday, useNow } from '@/lib/time'
import { useCommunity, useViewer } from '@/store/community'
import { useRoads } from '@/store/roads'
import { toast } from '@/store/toast'
import { useCommutes, useTravel } from '@/store/travel'
import { AiTag, Button, EmptyState, IconButton, Menu, severityIcon, Skeleton } from '../ui'
import { commutePath } from './paths'
import { RouteRibbon } from './RouteRibbon'
import { clock, daysText, dayShort } from './words'

/** Keeps every saved commute checked against the city, for as long as this screen is open. */
export function useCommuteChecks() {
  const commutes = useCommutes()
  const roads = useRoads()
  const setChecks = useTravel((s) => s.setChecks)
  useEffect(() => {
    if (!roads || !commutes.length) return
    let open = true
    checkCommutes(commutes, roads).then((checks) => { if (open) setChecks(checks) }, () => undefined)
    return () => { open = false }
  }, [commutes, roads, setChecks])
}

const soon = 60 * 60_000
function whenText(commute: Commute, now: number): string {
  const next = nextDeparture(commute, now)
  if (next === null) return ''
  if (next - now < soon) return `Leaves in ${formatMinutes((next - now) / 60_000)}`
  return `${isToday(next, now) ? 'Today' : dayShort[new Date(next).getDay() as Weekday]} at ${clock(next)}`
}

/** One line on how the usual way looks. */
function Verdict({ check }: { check: CommuteCheck }) {
  const { usual, better, delay, level, leaveIn } = check
  const Icon = !usual.passable ? Waves : level ? severityIcon[level] : CircleCheck
  const title = !usual.passable ? 'Your usual way is under water' : delay >= 3 ? `${delay} min slower than usual` : 'On time'
  const worst = [...usual.hazards].sort((a, b) => Number(b.blocks) - Number(a.blocks) || b.adds - a.adds || worryOf([b]) - worryOf([a]))[0]
  return (
    <div className="mt-3">
      <div className="flex items-start gap-2">
        <Icon size={18} strokeWidth={2.4} aria-hidden className={cn('mt-0.5 shrink-0', level ? `level-${level} text-(--level)` : 'text-success')} />
        <div className="min-w-0 flex-1">
          <p className="text-body leading-snug font-semibold">{title}</p>
          <p className="text-small text-ink-2">{!worst ? 'Nothing reported on the way' : worst.kind === 'water' ? `About ${worst.depthCm} cm at ${shortPlace(worst.title)}` : worst.title}</p>
        </div>
        <span className={cn('display-face tabular text-h3 leading-tight', !usual.passable && 'text-ink-3 line-through')}>{formatMinutes(usual.minutes)}</span>
      </div>
      <RouteRibbon route={usual} scale={Math.max(usual.minutes, check.usualMinutes, better?.minutes ?? 0)} usual={check.usualMinutes} className="mt-2.5" />
      {better && (
        <>
          <p className="mt-3 text-small text-ink-2">Better today: <span className="font-semibold text-ink">{better.via[0] ?? 'side streets'}, {formatMinutes(better.minutes)}</span></p>
          <RouteRibbon route={better} scale={Math.max(usual.minutes, check.usualMinutes, better.minutes)} className="mt-1.5" />
        </>
      )}
      {leaveIn > 0 && <p className="mt-2.5"><AiTag>Simulated forecast for {clock(check.checkedAt + leaveIn * 3_600_000)}</AiTag></p>}
    </div>
  )
}

function CommuteCard({ commute, onEdit, onOpen }: { commute: Commute; onEdit: () => void; onOpen: () => void }) {
  const check = useTravel((s) => s.checks[commute.id])
  const { removeCommute } = useTravel()
  const receive = useCommunity((s) => s.receive)
  const now = useNow()
  const Kind = commuteIcon(commute.kind)
  const Mode = modeText[commute.by].icon

  const preview = () => {
    if (!commute.alerts.on) return toast.info('Alerts are off for this commute', 'Edit it to switch them on.')
    const notification = check && commuteAlert(commute, check, Date.now())
    if (notification) receive({ type: 'notification', notification })
    else toast.success('Nothing to warn you about', 'We only send an alert when something is wrong on the way.')
  }
  const remove = () => {
    const undo = removeCommute(commute.id)
    toast.info(`“${commute.name}” removed`, 'Its alerts have stopped. Past journeys stay in your history.', { label: 'Undo', onClick: undo })
  }
  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-ink"><Kind size={20} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-h3 leading-tight">{commute.name}</h3>
          <p className="mt-1 text-small text-ink-2">{commute.from.name} to {commute.to.name}</p>
        </div>
        <Menu
          trigger={<IconButton icon={Ellipsis} label={`More for ${commute.name}`} size="sm" className="-mt-1 -mr-1.5" />}
          entries={[{ label: 'Edit', icon: Pencil, onSelect: onEdit }, { label: 'Remove', icon: Trash2, onSelect: remove, danger: true }]}
        />
      </div>
      <p className="tabular mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ink-2">
        <span className="flex items-center gap-1.5"><Mode size={16} aria-hidden className="text-ink-3" />{modeText[commute.by].label}</span>
        <span>{daysText(commute.days)}, {commute.leaveAt}</span>
        <span className="font-semibold text-ink">{whenText(commute, now)}</span>
      </p>
      {check ? <Verdict check={check} /> : <div role="status" aria-label="Checking the way" className="mt-3 grid gap-2.5"><Skeleton className="h-5 w-3/5" /><Skeleton className="h-3 rounded-full" /></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" trailingIcon={ArrowRight} onClick={onOpen}>See the routes</Button>
        <Button size="sm" variant="ghost" icon={commute.alerts.on ? BellRing : BellOff} disabled={!check} onClick={preview}>Preview alert</Button>
      </div>
    </li>
  )
}

/** What someone who is not signed in sees where their own things would be. */
export function SignInFirst({ title, children }: { title: string; children: string }) {
  const navigate = useNavigate()
  return (
    <EmptyState icon={LogIn} title={title} action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={() => navigate(`/sign-in?next=${encodeURIComponent(commutePath())}`)}>Sign in or join</Button>{!isLive && <Button variant="secondary" onClick={signInDemo}>Continue as Ayesha</Button>}</div>}>
      {children}
    </EmptyState>
  )
}

/** Saved commutes, soonest first, each with how it looks right now. */
export function CommutePanel({ onEdit, onOpen, onPlan }: { onEdit: (commute: Commute) => void; onOpen: (commute: Commute) => void; onPlan: () => void }) {
  const viewer = useViewer()
  const commutes = useCommutes()
  const now = useNow()
  if (!viewer) return <SignInFirst title="Save the trips you make every week">We check each one before you leave, and warn you about water, delays and new reports on the way.</SignInFirst>
  if (!commutes.length) return <EmptyState icon={Route} title="No saved commutes yet" action={<Button onClick={onPlan}>Plan a trip</Button>}>Plan a trip you make often, then choose Save commute. We will check it before you leave.</EmptyState>
  const sorted = [...commutes].sort((a, b) => (nextDeparture(a, now) ?? Infinity) - (nextDeparture(b, now) ?? Infinity))
  return (
    <>
      <ul className="grid gap-3">{sorted.map((c) => <CommuteCard key={c.id} commute={c} onEdit={() => onEdit(c)} onOpen={() => onOpen(c)} />)}</ul>
      <Button variant="ghost" size="sm" className="mt-3" onClick={onPlan}>Plan another trip</Button>
    </>
  )
}
