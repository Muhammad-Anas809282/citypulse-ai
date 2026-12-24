import { ArrowRight, CalendarClock, History, Trash2 } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { modeText } from '@/config/travel'
import { formatMinutes, journeyStats, slowestDay, type Journey } from '@/domain/commute'
import { formatDistance } from '@/domain/geo'
import { fullTime } from '@/lib/time'
import { useViewer } from '@/store/community'
import { toast } from '@/store/toast'
import { useCommutes, useJourneys, useTravel } from '@/store/travel'
import { useTrip } from '@/store/trip'
import { Button, ChipGroup, DemoTag, Dialog, DialogClose, EmptyState, Skeleton } from '../ui'
import { SignInFirst } from './CommutePanel'
import { dayName } from './words'

const JourneyChart = lazy(() => import('./JourneyChart'))
const PAGE = 8

const Figure = ({ value, label }: { value: string; label: string }) => (
  <div><dt className="text-small text-ink-2">{label}</dt><dd className="display-face tabular text-[1.75rem] leading-tight tracking-[-0.03em]">{value}</dd></div>
)

/** Half the trips took less than this, half took more. One bad day does not move it. */
function middle(journeys: Journey[]): number {
  const sorted = journeys.map((j) => j.minutes).sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

function JourneyRow({ journey, name, onAgain }: { journey: Journey; name?: string; onAgain: () => void }) {
  const Mode = modeText[journey.by].icon
  const off = journey.minutes - journey.expected
  return (
    <li className="flex items-start gap-3 border-b border-line py-3 last:border-0">
      <Mode size={18} aria-label={modeText[journey.by].label} className="mt-0.5 shrink-0 text-ink-3" />
      <div className="min-w-0 flex-1">
        <p className="leading-snug font-semibold">{name ?? `${journey.from.name} to ${journey.to.name}`}</p>
        <p className="tabular text-small text-ink-2">{fullTime(journey.startedAt)}. {formatDistance(journey.km * 1000)}{journey.via[0] ? ` by ${journey.via[0]}` : ''}</p>
        {journey.avoided.length > 0 && <p className="mt-0.5 text-small text-ink-2">Went around: {journey.avoided.join(', ')}</p>}
        <Button size="sm" variant="ghost" trailingIcon={ArrowRight} className="-ml-3" onClick={onAgain}>Plan again</Button>
      </div>
      <p className="tabular shrink-0 text-right"><span className="font-semibold">{formatMinutes(journey.minutes)}</span><span className="block text-small text-ink-3">{Math.abs(off) < 2 ? 'as planned' : `${Math.abs(off)} min ${off > 0 ? 'over' : 'under'}`}</span></p>
    </li>
  )
}

/** Where someone has been, how long it took, and what it tells them about their week. */
export function HistoryPanel({ onPlan }: { onPlan: () => void }) {
  const viewer = useViewer()
  const journeys = useJourneys()
  const commutes = useCommutes()
  const clearHistory = useTravel((s) => s.clearHistory)
  const change = useTrip((s) => s.change)
  const tracked = commutes.filter((c) => journeys.filter((j) => j.commuteId === c.id).length > 1)
  const [picked, setPicked] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  if (!viewer) return <SignInFirst title="Keep a record of your journeys">See how long your trips really take, which days are slow, and what you went around.</SignInFirst>
  if (!journeys.length) return <EmptyState icon={History} title="No journeys yet" action={<Button onClick={onPlan}>Plan a trip</Button>}>Choose a route, press Start journey, and tell us when you arrive. It will show up here.</EmptyState>

  const commute = tracked.find((c) => c.id === picked) ?? tracked[0]
  const own = commute ? journeys.filter((j) => j.commuteId === commute.id) : []
  const typical = middle(own)
  const slow = slowestDay(own)
  const stats = journeyStats(journeys)
  const again = ({ from, to, by }: Journey) => { change({ from, to, by, leaveIn: 0 }); onPlan() }
  const clear = () => toast.info('Journey history cleared', undefined, { label: 'Undo', onClick: clearHistory(viewer.id) })

  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Figure label="Journeys" value={String(stats.trips)} />
        <Figure label="Time saved" value={stats.saved ? formatMinutes(stats.saved) : '0 min'} />
        <Figure label="Problems avoided" value={String(stats.avoided)} />
        <Figure label="Arrived to plan" value={`${Math.round(stats.onTime * 100)}%`} />
      </dl>
      <p className="mt-2 text-small text-ink-3">Time saved is against your usual way on the same day. To plan means within 5 minutes.</p>

      {commute && (
        <section className="mt-6">
          <h3 className="mb-2 text-h3">How long it takes</h3>
          {tracked.length > 1 && <ChipGroup single label="Commute" options={tracked.map((c) => ({ value: c.id, label: c.name }))} value={[commute.id]} onValueChange={([id]) => setPicked(id ?? null)} />}
          <div className="mt-3"><Suspense fallback={<Skeleton className="h-42 rounded-md" />}><JourneyChart journeys={own} typical={typical} label={`Minutes for each trip: ${commute.name}`} /></Suspense></div>
          <p className="mt-1 flex items-center gap-2 text-small text-ink-3"><span aria-hidden className="w-5 shrink-0 border-t-2 border-dashed border-ink" />A typical trip takes {formatMinutes(typical)}.</p>
          {slow && <p className="mt-3 flex items-start gap-2.5 rounded-md bg-sunken px-3 py-2.5 text-body"><CalendarClock size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-2" /><span><span className="font-semibold">{dayName[slow.day]}s take about {slow.extra} min longer.</span> Leave a little earlier.</span></p>}
        </section>
      )}

      <section className="mt-6">
        <h3 className="text-h3">Past journeys</h3>
        <ul className="mt-1">{journeys.slice(0, shown).map((j) => <JourneyRow key={j.id} journey={j} name={commutes.find((c) => c.id === j.commuteId)?.name} onAgain={() => again(j)} />)}</ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {journeys.length > shown && <Button size="sm" variant="secondary" onClick={() => setShown(shown + PAGE)}>Show more</Button>}
          <Dialog
            title="Clear your journey history?"
            description="This removes every past journey and its times. Your saved commutes stay."
            trigger={<Button size="sm" variant="ghost" icon={Trash2}>Clear history</Button>}
            footer={<><DialogClose><Button variant="ghost">Keep it</Button></DialogClose><DialogClose><Button variant="danger" onClick={clear}>Clear history</Button></DialogClose></>}
          />
        </div>
        <p className="mt-4 flex flex-wrap items-center gap-2 text-small text-ink-3"><DemoTag />Only you can see your journeys.</p>
      </section>
    </>
  )
}
