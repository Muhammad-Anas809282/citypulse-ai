import { ArrowUpDown, Waves } from 'lucide-react'
import { useMemo } from 'react'
import { modeText } from '@/config/travel'
import { needPlace, places as cityPlaces } from '@/data/destinations'
import { betterTime, formatMinutes, leaveHours, travelModes, type LeaveIn, type Place } from '@/domain/commute'
import { useCommutes, useTravel } from '@/store/travel'
import { useTrip } from '@/store/trip'
import { AiTag, IconButton, Skeleton, Tiles, Tooltip } from '../ui'
import { PlacePicker } from './PlacePicker'
import { clock } from './words'

const popular = ['i-i-chundrigar-road-habib-bank-plaza', 'university-of-karachi', 'aga-khan-university-hospital', 'jinnah-international-airport', 'lucky-one-mall'].map(needPlace)
const unique = (list: Place[]) => list.filter((p, i) => list.findIndex((q) => q.id === p.id) === i)
/** "24 min" fits a tile. "1 h 24 min" does not, so tiles say "1:24 h". */
export const tileTime = (minutes: number) => (minutes < 60 ? formatMinutes(minutes) : `${Math.floor(Math.round(minutes) / 60)}:${String(Math.round(minutes) % 60).padStart(2, '0')} h`)

const Flooded = () => <><Waves size={13} strokeWidth={2.6} aria-hidden className="text-critical" /><span className="font-semibold text-critical-ink">Water</span></>

export type End = 'from' | 'to'

/** Where from, where to, how and when. */
export function TripForm({ onPickOnMap, now }: { onPickOnMap: (end: End) => void; now: number }) {
  const { from, to, by, leaveIn, plan, status, change, swap } = useTrip()
  const commutes = useCommutes()
  const { recents, remember } = useTravel()
  const own = useMemo(() => unique(commutes.flatMap((c) => [c.from, c.to])), [commutes])
  const recent = recents.filter((p) => !own.some((o) => o.id === p.id)).slice(0, 4)
  const all = useMemo(() => unique([...own, ...cityPlaces]), [own])
  const offers = [{ title: 'Your places', places: own }, { title: 'Recent', places: recent }, { title: 'Popular', places: popular.filter((p) => !recent.some((r) => r.id === p.id)) }]
  const pick = (end: End) => (place: Place | null) => {
    if (place) remember(place)
    change({ [end]: place })
  }
  const ready = Boolean(from && to)
  const waiting = status === 'planning' && !plan
  const best = plan ? betterTime(plan.leave, leaveIn) : null

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[1rem_minmax(0,1fr)_2.25rem] items-center gap-x-2.5">
        {/* The same ring, line and pin that mark the trip on the map. */}
        <span aria-hidden className="flex h-full flex-col items-center py-4">
          <span className="size-3 shrink-0 rounded-full border-3 border-primary" />
          <span className="my-1.5 w-0.5 flex-1 rounded-full bg-line-strong" />
          <span className="size-3 shrink-0 rotate-45 rounded-[4px_4px_0_4px] bg-primary" />
        </span>
        <div className="grid gap-2">
          <PlacePicker label="Start" placeholder="Where from?" value={from} onPick={pick('from')} offers={offers} places={all} onPickOnMap={() => onPickOnMap('from')} />
          <PlacePicker label="Destination" placeholder="Where to?" value={to} onPick={pick('to')} offers={offers} places={all} onPickOnMap={() => onPickOnMap('to')} />
        </div>
        <Tooltip content="Swap start and destination"><IconButton icon={ArrowUpDown} size="sm" label="Swap start and destination" disabled={!from && !to} onClick={swap} /></Tooltip>
      </div>

      <section>
        <h3 className="mb-1.5 text-small font-semibold">How</h3>
        <Tiles
          label="Travel method"
          value={by}
          onValueChange={(mode) => change({ by: mode })}
          options={travelModes.map((mode) => {
            const found = plan?.modes[mode]
            const figure = !ready || (!plan && !waiting) ? undefined : waiting ? <Skeleton className="h-3 w-9" /> : !found ? <span className="text-ink-3">No line</span> : found.passable ? tileTime(found.minutes) : <Flooded />
            return { value: mode, label: modeText[mode].label, icon: modeText[mode].icon, figure, spoken: !plan ? undefined : !found ? 'no line links these places' : found.passable ? formatMinutes(found.minutes) : 'blocked by water' }
          })}
        />
      </section>

      <section>
        <div className="mb-1.5 flex min-h-6 items-center justify-between gap-2"><h3 className="text-small font-semibold">When</h3>{leaveIn > 0 && <AiTag>Simulated forecast</AiTag>}</div>
        <Tiles
          label="When you leave"
          value={String(leaveIn) as `${LeaveIn}`}
          onValueChange={(hours) => change({ leaveIn: Number(hours) as LeaveIn })}
          options={leaveHours.map((hours) => {
            const found = plan?.leave.find((l) => l.hours === hours)
            const figure = !ready || (!plan && !waiting) ? undefined : waiting ? <Skeleton className="h-3 w-9" /> : !found ? '' : found.passable ? tileTime(found.minutes) : <Flooded />
            return {
              value: `${hours}`, label: hours === 0 ? 'Now' : clock(now + hours * 3_600_000), forecast: hours > 0, best: best?.hours === hours, figure,
              spoken: `${hours ? `in ${hours} ${hours === 1 ? 'hour' : 'hours'}, forecast` : 'as things stand'}${found ? `, ${found.passable ? formatMinutes(found.minutes) : 'blocked by water'}` : ''}${best?.hours === hours ? ', best time' : ''}`,
            }
          })}
        />
      </section>
    </div>
  )
}
