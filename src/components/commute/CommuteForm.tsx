import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { commuteKinds, modeText } from '@/config/travel'
import { COMMUTE_NAME_MAX, commuteProblems, defaultAlerts, type Commute, type CommuteAlerts, type CommuteKind, type Place, type Trip, type Weekday, weekOrder } from '@/domain/commute'
import { useTravel } from '@/store/travel'
import { toast } from '@/store/toast'
import { useTrip } from '@/store/trip'
import { Button, Checkbox, ChipGroup, Dialog, Field, Input, Segmented, Switch } from '../ui'
import { dayShort } from './words'

export interface CommuteFormTarget {
  ownerId: string
  trip: Pick<Trip, 'from' | 'to' | 'by'>
  /** The commute being changed. Leave out to save a new one. */
  commute?: Commute
}

const kindOf = (place: Place): CommuteKind => (place.kind === 'study' ? 'study' : place.kind === 'work' ? 'work' : place.kind === 'home' ? 'home' : 'other')
const clip = (text: string) => (text.length > COMMUTE_NAME_MAX ? `${text.slice(0, COMMUTE_NAME_MAX - 1).trimEnd()}…` : text)
const delays: { value: '10' | '20' | '30'; label: string }[] = [{ value: '10', label: '10 min' }, { value: '20', label: '20 min' }, { value: '30', label: '30 min' }]

function Form({ target: { ownerId, trip, commute }, onDone }: { target: CommuteFormTarget; onDone: () => void }) {
  const saveCommute = useTravel((s) => s.saveCommute)
  const [name, setName] = useState(commute?.name ?? clip(trip.to.name.split(',')[0]!))
  const [kind, setKind] = useState<CommuteKind>(commute?.kind ?? kindOf(trip.to))
  const [days, setDays] = useState<Weekday[]>(commute?.days ?? [1, 2, 3, 4, 5])
  const [leaveAt, setLeaveAt] = useState(commute?.leaveAt ?? '08:00')
  const [alerts, setAlerts] = useState<CommuteAlerts>(commute?.alerts ?? defaultAlerts)
  const [back, setBack] = useState(false)
  const [backAt, setBackAt] = useState('17:00')
  const [tried, setTried] = useState(false)

  const problems = commuteProblems({ name, days, leaveAt })
  const backProblem = back ? commuteProblems({ name, days, leaveAt: backAt }).leaveAt : undefined
  const shown = tried ? problems : {}
  const setAlert = (changes: Partial<CommuteAlerts>) => setAlerts({ ...alerts, ...changes })
  const Mode = modeText[trip.by].icon

  const save = () => {
    setTried(true)
    if (Object.keys(problems).length || backProblem) return
    const base = { ownerId, by: trip.by, days, alerts, createdAt: commute?.createdAt ?? Date.now() }
    const saved: Commute = { ...base, id: commute?.id ?? crypto.randomUUID(), name: name.trim(), kind, from: trip.from, to: trip.to, leaveAt }
    saveCommute(saved)
    if (back) saveCommute({ ...base, id: crypto.randomUUID(), name: clip(`${name.trim()}, way back`), kind: kindOf(trip.from), from: trip.to, to: trip.from, leaveAt: backAt })
    // The trip on screen now belongs to this commute, so the planner offers to edit it, not to save it twice.
    const { from, to } = useTrip.getState()
    if (from?.id === trip.from.id && to?.id === trip.to.id) useTrip.setState({ commuteId: saved.id })
    onDone()
    toast.success(commute ? 'Commute updated' : back ? 'Both commutes saved' : 'Commute saved', alerts.on ? 'We check it half an hour before you leave.' : 'Alerts are off for this one.')
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); save() }} className="grid gap-5 pb-5">
      <p className="flex items-center gap-2.5 rounded-md bg-sunken px-3 py-2.5 text-small text-ink-2">
        <Mode size={18} aria-label={modeText[trip.by].label} className="shrink-0 text-ink" />
        <span><span className="font-semibold text-ink">{trip.from.name}</span> to <span className="font-semibold text-ink">{trip.to.name}</span></span>
      </p>
      <Field label="Name" error={shown.name}><Input value={name} maxLength={COMMUTE_NAME_MAX + 10} onChange={(e) => setName(e.target.value)} /></Field>
      <fieldset className="grid gap-1.5"><legend className="mb-1.5 text-small font-semibold">What for</legend><ChipGroup single label="What for" options={commuteKinds} value={[kind]} onValueChange={([k]) => k && setKind(k)} /></fieldset>
      <fieldset>
        <legend className="mb-1.5 text-small font-semibold">Days</legend>
        <ChipGroup label="Days" options={weekOrder.map((d) => ({ value: `${d}`, label: dayShort[d] }))} value={days.map(String)} onValueChange={(v) => setDays(v.map(Number) as Weekday[])} />
        {shown.days && <p role="alert" className="mt-1.5 text-small text-critical-ink">{shown.days}</p>}
      </fieldset>
      <Field label="You leave at" error={shown.leaveAt} className="max-w-40"><Input type="time" value={leaveAt} onChange={(e) => setLeaveAt(e.target.value)} className="tabular" /></Field>
      {!commute && (
        <div>
          <Checkbox label="Save the way back too" checked={back} onCheckedChange={setBack} />
          {back && <Field label="You head back at" error={tried ? backProblem : undefined} className="mt-1 max-w-40 pl-9"><Input type="time" value={backAt} onChange={(e) => setBackAt(e.target.value)} className="tabular" /></Field>}
        </div>
      )}
      <section className="border-t border-line pt-3">
        <Switch label="Alert me before I leave" detail="Once, in the half hour before, and only if something is wrong" checked={alerts.on} onCheckedChange={(on) => setAlert({ on })} />
        {alerts.on && (
          <div className="mt-2 grid gap-1">
            <p aria-hidden className="text-small font-semibold">Tell me when the trip is slower by</p>
            <div><Segmented label="Tell me when the trip is slower by" options={delays} value={`${alerts.delay}`} onValueChange={(v) => setAlert({ delay: Number(v) as CommuteAlerts['delay'] })} /></div>
            <div className="mt-1">
              <Checkbox label="Any water on my way" checked={alerts.water} onCheckedChange={(water) => setAlert({ water })} />
              <Checkbox label="New citizen reports on my way" checked={alerts.reports} onCheckedChange={(reports) => setAlert({ reports })} />
            </div>
          </div>
        )}
      </section>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" trailingIcon={ArrowRight}>{commute ? 'Save changes' : 'Save commute'}</Button>
      </div>
    </form>
  )
}

/** Saves a trip as something people do every week, with alerts they control. */
export function CommuteForm({ target, onClose }: { target: CommuteFormTarget | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()} title={target?.commute ? 'Edit commute' : 'Save commute'} description="We watch the way for you and tell you before you set off.">
      {target && <Form key={target.commute?.id ?? 'new'} target={target} onDone={onClose} />}
    </Dialog>
  )
}
