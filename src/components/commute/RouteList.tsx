import { BookmarkPlus, FilePlus2, Navigation, Waves } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { Link } from 'react-router'
import { avoidedBy, delayOf, formatMinutes, type RouteHazard, type RouteOption, type TripPlan } from '@/domain/commute'
import { formatDistance } from '@/domain/geo'
import { cn } from '@/lib/cn'
import { useTravel } from '@/store/travel'
import { useTrip } from '@/store/trip'
import { useViewer } from '@/store/community'
import { useAccountGate } from '../community/useAccountGate'
import { PlaceRow } from '../explorer/rows'
import { wizardPath } from '../report/paths'
import { Accordion, Badge, Button } from '../ui'
import { RouteRibbon } from './RouteRibbon'
import { hazardDetail, stepDetail, stepText, tagText, troubleLine, turnIcon } from './words'

export function Steps({ route }: { route: Pick<RouteOption, 'steps'> }) {
  return (
    <ol className="grid gap-3">
      {route.steps.map((s, i) => {
        const Icon = turnIcon[s.turn]
        return (
          <li key={i} className="flex items-start gap-3">
            <Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-primary" />
            <span className="min-w-0"><span className="block leading-snug font-semibold text-ink">{stepText(s)}</span>{s.turn !== 'arrive' && <span className="tabular text-small text-ink-3">{stepDetail(s)}</span>}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Details({ route, plan, onHazard, onSave }: { route: RouteOption; plan: TripPlan; onHazard: (h: RouteHazard) => void; onSave: () => void }) {
  const viewer = useViewer()
  const gate = useAccountGate()
  const { startJourney } = useTravel()
  const commuteId = useTrip((s) => s.commuteId)
  const usual = plan.routes.find((r) => r.tags.includes('usual')) ?? route
  const start = () => gate('keep a record of your journeys', () => {
    if (!viewer) return
    startJourney({ ownerId: viewer.id, trip: plan.trip, route, usualWay: usual.minutes, avoided: avoidedBy(route, usual), commuteId: commuteId ?? undefined, startedAt: Date.now(), skipped: 0 })
  })
  const leavesNow = plan.trip.leaveIn === 0
  return (
    <div className="border-t border-line px-4 pt-3 pb-4">
      {route.hazards.length > 0 && (
        <>
          <h4 className="text-small font-semibold text-ink-2">On this way</h4>
          <ul className="-mx-2 mt-0.5">{route.hazards.map((h) => <PlaceRow key={h.id} level={h.level} title={h.title} detail={hazardDetail(h)} onPress={() => onHazard(h)} />)}</ul>
        </>
      )}
      <Accordion items={[{ id: 'steps', title: `Directions, ${route.steps.length} ${route.steps.length === 1 ? 'step' : 'steps'}`, content: <Steps route={route} /> }]} />
      {!route.passable && <p className="mb-3 flex items-start gap-2 text-small font-semibold text-critical-ink"><Waves size={17} aria-hidden className="mt-0.5 shrink-0" />The water on this way is too deep. We will not guide you through it.</p>}
      <div className="flex flex-wrap gap-2">
        {route.passable && leavesNow && <Button size="sm" icon={Navigation} onClick={start}>Start journey</Button>}
        <Button size="sm" variant="secondary" icon={BookmarkPlus} onClick={() => gate('save a commute', onSave)}>{commuteId ? 'Edit commute' : 'Save commute'}</Button>
        <Button asChild size="sm" variant="ghost" icon={FilePlus2}><Link to={wizardPath()}>Report a problem</Link></Button>
      </div>
    </div>
  )
}

/** Up to three ways, drawn on one time scale so their lengths compare at a glance. */
export function RouteList({ plan, chosenId, onHazard, onSave }: { plan: TripPlan; chosenId: string; onHazard: (h: RouteHazard) => void; onSave: () => void }) {
  const choose = useTrip((s) => s.choose)
  const scale = Math.max(plan.usualMinutes, ...plan.routes.map((r) => r.minutes))
  return (
    <section>
      <h3 className="text-h3">{plan.routes.length === 1 ? 'One way there' : `${plan.routes.length} ways there`}</h3>
      <RadioGroup.Root aria-label="Routes" value={chosenId} onValueChange={choose} className="mt-3 grid gap-2.5">
        {plan.routes.map((r) => {
          const active = r.id === chosenId
          const more = delayOf(r, plan.usualMinutes)
          return (
            <div key={r.id} className={cn('overflow-hidden rounded-lg border transition-[border-color] duration-150', active ? 'border-primary bg-surface ring-1 ring-primary' : 'border-line bg-surface hover:border-line-strong')}>
              <RadioGroup.Item value={r.id} className="group block w-full p-4 text-left -outline-offset-3">
                <span className="flex items-start justify-between gap-3">
                  <span className={cn('display-face tabular text-[1.625rem] leading-none tracking-[-0.02em]', !r.passable && 'text-ink-3 line-through decoration-2')}>{formatMinutes(r.minutes)}</span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {!r.passable && <Badge tone="critical" icon={Waves}>Under water</Badge>}
                    {r.tags.filter((t) => r.passable || t === 'usual').slice(0, 2).map((t) => <Badge key={t} tone={tagText[t].tone}>{tagText[t].label}</Badge>)}
                  </span>
                </span>
                <span className="mt-1.5 block text-body leading-snug font-semibold">{r.via.length ? `By ${r.via.join(', then ')}` : 'By side streets'}</span>
                <span className="tabular mt-0.5 block text-small text-ink-2">{formatDistance(r.km * 1000)}{r.passable && more >= 2 ? `, ${more} min more than usual` : ''}. {troubleLine(r.hazards)}</span>
                <RouteRibbon route={r} scale={scale} active={active} usual={plan.usualMinutes} className="mt-2.5" />
                {!active && <span className="sr-only">Choose this way</span>}
              </RadioGroup.Item>
              {active && <Details route={r} plan={plan} onHazard={onHazard} onSave={onSave} />}
            </div>
          )
        })}
      </RadioGroup.Root>
      <p className="mt-3 flex items-center gap-2 text-small text-ink-3"><span aria-hidden className="h-4 w-0.5 shrink-0 rounded-full bg-ink" />A normal day takes {formatMinutes(plan.usualMinutes)}. Colour shows where the trouble is.</p>
    </section>
  )
}

