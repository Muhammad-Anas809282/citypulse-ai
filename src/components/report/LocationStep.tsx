import { LocateFixed, MapPin } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { areaCentres, landmarks } from '@/data/places'
import { distance, formatDistance, nearest, type LatLng } from '@/domain/geo'
import { locationReady, PLACE_MAX, PLACE_REACH, placeAdrift, placeProblem } from '@/domain/reporting'
import { useMyLocation, type LocationProblem } from '@/lib/useMyLocation'
import { useViewer } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useDraft } from '@/store/draft'
import { UserText } from '../community/UserText'
import { MediaImage } from '../media/MediaImage'
import { Button, Card, Field, Input, Select, Skeleton } from '../ui'
import { WizardBody } from './WizardFrame'

const PinMap = lazy(() => import('../map/PinMap'))
const centres = Object.entries(areaCentres).map(([area, position]) => ({ area, position }))
/** Further than this from an area's centre, choosing that area also moves the pin there. */
const AREA_REACH = 4000

const locationProblems: Record<LocationProblem, string> = {
  denied: 'Location is switched off for this site. Allow it in your browser, or move the map by hand.',
  missing: 'Your device could not find where you are. Move the map by hand.',
  slow: 'Finding you took too long. Try again, or move the map by hand.',
  outside: 'You seem to be outside Karachi. Move the map to where the problem is.',
}

/** Nearby places people actually use for directions. */
function LandmarkChips({ position, onPick }: { position: LatLng; onPick: (name: string) => void }) {
  const close = landmarks.map((l) => ({ ...l, metres: distance(l.position, position) })).filter((l) => l.metres < PLACE_REACH).sort((a, b) => a.metres - b.metres).slice(0, 3)
  if (!close.length) return null
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-small text-ink-3">Close to the pin:</span>
      {close.map((l) => (
        <button key={l.name} type="button" onClick={() => onPick(l.name)} className="min-h-9 rounded-sm border border-line-strong bg-surface px-2.5 text-small font-semibold text-ink-2 transition-[border-color,color,scale] duration-150 hover:border-primary hover:text-ink active:scale-[0.97]">
          {l.name} <span className="tabular font-normal text-ink-3">{formatDistance(l.metres)}</span>
        </button>
      ))}
    </div>
  )
}

function Recap() {
  const { media, body } = useDraft()
  return (
    <Card padded={false} className="overflow-hidden max-xl:hidden">
      {media[0] && <div className="aspect-8/5"><MediaImage media={media[0]} /></div>}
      <div className="p-5"><h2 className="text-h3">What you are reporting</h2><UserText className="mt-1.5 line-clamp-6 text-body text-ink-2">{body}</UserText></div>
    </Card>
  )
}

export function LocationStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const draft = useDraft()
  const { position, area, place, update } = draft
  const adrift = placeAdrift(draft)
  const viewer = useViewer()
  const areas = useDirectory((s) => s.areas)
  const [asked, setAsked] = useState(false)
  const [notice, setNotice] = useState<string>()
  const placeField = useRef<HTMLDivElement>(null)

  const moveTo = (to: LatLng) => { setNotice(undefined); update({ position: to, area: nearest(centres, to)?.item.area ?? area }) }
  const chooseArea = (name: string) => {
    const centre = areaCentres[name]
    const far = centre && (!position || distance(position, centre) > AREA_REACH)
    update({ area: name, ...(far && { position: centre }) })
  }
  const { find: findMe, finding } = useMyLocation({ onFound: moveTo, onProblem: (p) => setNotice(locationProblems[p]) })
  const next = () => {
    if (locationReady(draft)) return onNext()
    setAsked(true)
    if (position && area) placeField.current?.querySelector('input')?.focus()
  }

  return (
    <WizardBody aside={<Recap />} onBack={onBack} onNext={next} nextLabel="Check my report">
      <Card className="sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-body text-ink-2"><MapPin size={18} aria-hidden className="shrink-0 text-primary" />Move the map until the pin sits on the spot.</p>
          <Button variant="secondary" size="sm" icon={LocateFixed} loading={finding} onClick={findMe}>Use my location</Button>
        </div>
        <Suspense fallback={<Skeleton className="h-80 rounded-md sm:h-96" />}>
          <PinMap position={position} fallback={viewer?.homeArea ? areaCentres[viewer.homeArea] : undefined} onMove={moveTo} label="Map of Karachi. Drag, or use the arrow keys, to place the pin." className="h-80 sm:h-96" />
        </Suspense>
        {notice && <p role="alert" className="mt-3 text-small text-critical-ink">{notice}</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <Field label="Area" error={asked && !area ? 'Choose the area.' : undefined}>
            <Select value={area ?? ''} onValueChange={chooseArea} options={areas.map((a) => ({ value: a, label: a }))} />
          </Field>
          <div ref={placeField}>
            <Field label="Landmark or street" error={(asked && placeProblem(place)) || undefined}>
              <Input value={place} maxLength={PLACE_MAX + 20} onChange={(e) => update({ place: e.target.value })} placeholder="NIPA Chowrangi, university side" />
            </Field>
            {adrift !== null && (
              <div role="status" className="mt-2.5 rounded-md bg-moderate-soft p-3 text-small text-moderate-ink">
                <p className="font-semibold">The pin is now {formatDistance(adrift)} from where you named this. Does it still match?</p>
                <div className="mt-2 flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => { update({ place: '' }); placeField.current?.querySelector('input')?.focus() }}>Clear it</Button>
                  <Button variant="ghost" size="sm" onClick={() => update({ place })}>It still matches</Button>
                </div>
              </div>
            )}
            {position && <LandmarkChips position={position} onPick={(name) => update({ place: name })} />}
          </div>
        </div>
        <p className="mt-5 text-small text-ink-3">The pin is public, so place it on the problem and not on a home.</p>
      </Card>
    </WizardBody>
  )
}
