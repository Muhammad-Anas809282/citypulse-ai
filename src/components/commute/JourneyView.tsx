import { Check, CirclePlay, Pause, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { modeText } from '@/config/travel'
import { formatMinutes, minutesInto, newOnTheWay, nextHazard, type ActiveJourney, type RouteHazard } from '@/domain/commute'
import { isOpen } from '@/domain/community'
import { usePublicReports } from '@/store/community'
import { toast } from '@/store/toast'
import { useTravel } from '@/store/travel'
import { reportPath } from '../community/parts'
import { Accordion, Alert, Button, DemoTag, Field, Input, severityIcon } from '../ui'
import { RouteRibbon } from './RouteRibbon'
import { Steps } from './RouteList'
import { clock, hazardName } from './words'

const TICK = 5000
/** Minutes into a journey, kept fresh. Null when there is no journey. */
export function useJourneyMinute(journey: ActiveJourney | null): number | null {
  const [now, setNow] = useState(Date.now)
  const going = Boolean(journey)
  useEffect(() => {
    if (!going) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), TICK)
    return () => clearInterval(timer)
  }, [going])
  return journey ? Math.min(minutesInto(journey, now), journey.route.minutes) : null
}

/** Shows a whole trip in about ten seconds. */
const PLAY_SECONDS = 10
const PLAY_TICK = 200

function Arrived({ journey, minute, onSaved, onBack }: { journey: ActiveJourney; minute: number; onSaved: () => void; onBack: () => void }) {
  const finish = useTravel((s) => s.finishJourney)
  const expected = Math.round(journey.route.minutes)
  // Someone who taps early has usually just been trying it out, so start from the plan and let them correct it.
  const [value, setValue] = useState(String(minute >= expected / 2 ? Math.max(1, Math.round(minute)) : expected))
  const minutes = Number(value)
  const error = Number.isInteger(minutes) && minutes >= 1 && minutes <= 600 ? undefined : 'Enter whole minutes, from 1 to 600.'
  const save = () => {
    if (error) return
    const done = finish(minutes)
    const saved = done ? done.usualWay - done.minutes : 0
    toast.success('Journey saved', saved > 0 ? `${formatMinutes(minutes)}. About ${saved} min quicker than your usual way today.` : `${formatMinutes(minutes)}. It is in your history.`)
    onSaved()
  }
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); save() }} className="mt-4 grid gap-3 border-t border-line pt-4">
      <Field label="How many minutes did it take?" error={error} hint={error ? undefined : `The plan said ${expected}.`}><Input autoFocus inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 3))} className="tabular max-w-28" /></Field>
      <div className="flex flex-wrap gap-2"><Button type="submit" size="sm" icon={Check}>Save journey</Button><Button size="sm" variant="ghost" onClick={onBack}>Not there yet</Button></div>
    </form>
  )
}

/** The trip under way: how far, what is next, and anything new on the road ahead. */
export function JourneyView({ journey, minute, onHazard, onReroute, onSaved }: { journey: ActiveJourney; minute: number; onHazard: (h: RouteHazard) => void; onReroute: () => void; onSaved: () => void }) {
  const { skip, cancelJourney } = useTravel()
  const reports = usePublicReports()
  const [playing, setPlaying] = useState(false)
  const [arriving, setArriving] = useState(false)
  const { route, trip } = journey
  const left = Math.max(0, route.minutes - minute)
  const there = left < 0.5
  const next = nextHazard(route, minute)
  const fresh = newOnTheWay(journey, reports.filter(isOpen))
  const Mode = modeText[trip.by].icon
  const NextIcon = next && severityIcon[next.hazard.level]

  useEffect(() => {
    if (!playing) return
    if (there) return setPlaying(false)
    const timer = setInterval(() => skip(route.minutes / ((PLAY_SECONDS * 1000) / PLAY_TICK)), PLAY_TICK)
    return () => clearInterval(timer)
  }, [playing, there, route.minutes, skip])

  const cancel = () => {
    const { startJourney } = useTravel.getState()
    cancelJourney()
    toast.info('Journey stopped', 'It was not added to your history.', { label: 'Undo', onClick: () => startJourney(journey) })
  }
  return (
    <section aria-label="Your journey">
      <div className="rounded-lg border border-primary bg-surface p-4 ring-1 ring-primary">
        <p className="flex items-center gap-2 text-small font-semibold text-primary-ink"><Mode size={17} aria-hidden />On the way {modeText[trip.by].by}</p>
        <h2 className="mt-1 text-h2 text-balance">{trip.to.name}</h2>
        <p className="mt-3 flex items-baseline gap-2"><span className="display-face tabular text-[2.25rem] leading-none tracking-[-0.03em]">{there ? 'You are there' : formatMinutes(left)}</span>{!there && <span className="text-body text-ink-2">left, there by {clock(Date.now() + left * 60_000)}</span>}</p>
        <RouteRibbon route={route} scale={route.minutes} at={minute} className="mt-4" />
        <div aria-live="polite">
          {next && NextIcon && !there && (
            <button type="button" onClick={() => onHazard(next.hazard)} className={`level-${next.hazard.level} mt-4 flex w-full items-start gap-2.5 rounded-md bg-(--level-soft) px-3 py-2.5 text-left transition-[scale] duration-150 active:scale-[0.99]`}>
              <NextIcon size={18} strokeWidth={2.4} aria-hidden className="mt-0.5 shrink-0 text-(--level)" />
              <span className="min-w-0"><span className="block leading-snug font-semibold">{next.hazard.title}</span><span className="tabular text-small text-ink-2">{hazardName[next.hazard.kind]}{next.hazard.depthCm ? `, about ${next.hazard.depthCm} cm deep` : ''}, in {formatMinutes(next.inMinutes)}</span></span>
            </button>
          )}
          {!next && !there && <p className="mt-4 text-small text-ink-2">Nothing more is reported on the way.</p>}
        </div>
        {arriving ? <Arrived journey={journey} minute={minute} onSaved={onSaved} onBack={() => setArriving(false)} /> : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" icon={Check} onClick={() => { setPlaying(false); setArriving(true) }}>I have arrived</Button>
            {!there && <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onReroute}>Find another way</Button>}
            <Button size="sm" variant="ghost" icon={X} onClick={cancel}>Stop</Button>
          </div>
        )}
      </div>
      {fresh.length > 0 && (
        <div className="mt-3 grid gap-2">
          {fresh.map((r) => <Alert key={r.id} tone="warning" title={r.title} action={<Button asChild size="sm" variant="secondary"><Link to={reportPath(r.id)}>Open report</Link></Button>}>Reported on your way since you set off.</Alert>)}
        </div>
      )}
      <div className="mt-3"><Accordion items={[{ id: 'steps', title: `Directions, ${route.steps.length} ${route.steps.length === 1 ? 'step' : 'steps'}`, content: <Steps route={route} /> }]} /></div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3 text-small text-ink-3">
        <DemoTag />
        <span className="min-w-0 flex-1">Your place on the map is worked out from the time, not from GPS.</span>
        {!there && !arriving && <Button size="sm" variant="ghost" icon={playing ? Pause : CirclePlay} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play the trip'}</Button>}
      </div>
    </section>
  )
}
