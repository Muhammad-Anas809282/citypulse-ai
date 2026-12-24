import { ArrowRight, Check, MapPin, X } from 'lucide-react'
import type { LeafletMouseEvent } from 'leaflet'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { levelOf, type CitySignal } from '@/domain/city'
import { pointAt, type LeaveIn, type Place, type RouteHazard, type RouteOption } from '@/domain/commute'
import { isOpen } from '@/domain/community'
import { signalAt } from '@/domain/conditions'
import { distance, type LatLng } from '@/domain/geo'
import type { Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/time'
import { useCity } from '@/store/city'
import { useCommunity } from '@/store/community'
import { reportPath, TimeAgo } from '../community/parts'
import { signalFacts, signalFigure, signalIcon, signalName } from '../explorer/describe'
import { REPORT_SIZE, ReportMarker, reportLabel, SignalMarker, signalSize } from '../explorer/markers'
import { mapPath, signalPath } from '../explorer/paths'
import { useCityMap, useZoom } from '../map/CityMap'
import { MapMarker } from '../map/MapMarker'
import { MapPopup } from '../map/MapPopup'
import { MapShape } from '../map/MapShape'
import { still } from '../map/openCityMap'
import { AiTag, Button, CategoryIcon, DemoTag, SeverityBadge, StatusBadge } from '../ui'
import { hazardDetail } from './words'

export interface Picked {
  kind: 'signal' | 'report'
  id: string
}
export const pickedFrom = (h: RouteHazard): Picked => (h.signalId ? { kind: 'signal', id: h.signalId } : { kind: 'report', id: h.reportId! })

const DETAIL_ZOOM = 13

/** One way there: grey and pressable, or petrol with its trouble picked out. */
function Way({ route, chosen, onPress }: { route: RouteOption; chosen: boolean; onPress?: () => void }) {
  if (!chosen) {
    return (
      <>
        <MapShape points={route.path} kind="line" className="shape-way-casing" />
        <MapShape points={route.path} kind="line" className="shape-way" />
        <MapShape points={route.path} kind="line" className="shape-press" onPress={onPress} />
      </>
    )
  }
  return (
    <>
      {route.stretches.filter((s) => !s.foot).map((s, i) => <MapShape key={`c${i}`} points={s.path} kind="line" className="shape-route-casing" />)}
      {route.stretches.map((s, i) => <MapShape key={`l${i}`} points={s.path} kind="line" className={s.foot ? 'shape-steps' : s.level ? `shape-trouble level-${s.level}` : 'shape-route'} />)}
    </>
  )
}

/** The short hop between a door and the first road the map knows. */
function DoorStep({ place, path }: { place: Place; path: LatLng[] }) {
  const [first, last] = [path[0]!, path.at(-1)!]
  const road = distance(place.position, first) < distance(place.position, last) ? first : last
  const points = useMemo(() => [place.position, road], [place, road])
  return distance(place.position, road) > 25 ? <MapShape points={points} kind="line" className="shape-link" /> : null
}

function Ends({ from, to }: { from: Place | null; to: Place | null }) {
  return (
    <>
      {from && <MapMarker at={from.position} label={`Start: ${from.name}`} size={22} above={3400}><span className="block size-full rounded-full border-[6px] border-primary bg-surface shadow-float ring-2 ring-surface" /></MapMarker>}
      {to && (
        <MapMarker at={to.position} label={`Destination: ${to.name}`} size={34} lift={20} above={3500}>
          <span className="grid size-full place-items-center"><span className="grid size-7 rotate-45 place-items-center rounded-[50%_50%_4px_50%] bg-primary shadow-float ring-2 ring-surface"><span className="size-2.5 rounded-full bg-surface" /></span></span>
        </MapMarker>
      )}
    </>
  )
}

/** Pixels between a hazard and a start or destination pin before one hides the other. */
const CROWDED = 46

function SignalOnRoad({ signal, hours, dim, selected, ends, onPress }: { signal: CitySignal; hours: LeaveIn; dim: boolean; selected: boolean; ends: (Place | null)[]; onPress: () => void }) {
  const map = useCityMap()
  const zoom = useZoom()
  const lift = 'ring' in signal ? 30 : 22
  const crowded = ends.some((p) => p && map.project(p.position, zoom).distanceTo(map.project(signal.at, zoom).subtract([0, lift])) < CROWDED)
  const then = useMemo(() => signalAt(signal, hours), [signal, hours])
  const when = hours ? 'soon' : 'now'
  const level = levelOf(then, when)
  const detailed = zoom >= DETAIL_ZOOM || selected
  return (
    <>
      {'ring' in signal && <MapShape points={signal.ring} kind="area" behind className={cn('shape-flood', `level-${level}`, selected && 'is-selected')} onPress={onPress} />}
      {level !== 'low' && (
        <MapMarker at={signal.at} label={`${signalName[signal.kind]}. ${signal.title}. ${signalFigure(then, when)}${dim ? '. Not on this way' : ''}`} size={signalSize(then, when, detailed)} lift={crowded ? -24 : lift} above={selected ? 3300 : dim ? 100 : 1500} expanded={selected || undefined} onPress={onPress}>
          <span className={cn('block size-full', dim && !selected && 'opacity-60')}><SignalMarker signal={then} when={when} detailed={detailed} selected={selected} /></span>
        </MapMarker>
      )}
    </>
  )
}

function OnYourWay({ hazard }: { hazard?: RouteHazard }) {
  return hazard ? <p className="mt-3 rounded-md bg-primary-soft px-3 py-2 text-small font-semibold text-primary-ink">On your way. {hazardDetail(hazard)}.</p> : null
}

function SignalDetails({ signal, hazard, reports }: { signal: CitySignal; hazard?: RouteHazard; reports: Report[] }) {
  const now = useNow()
  const Icon = signalIcon[signal.kind]
  const linked = reports.filter((r) => signal.reportIds.includes(r.id) && isOpen(r))
  return (
    <div className="p-4">
      <div className="flex min-h-9 items-center gap-2 pr-10 text-small font-semibold text-ink-2"><Icon size={17} aria-hidden />{signalName[signal.kind]}</div>
      <h2 className="mt-1 text-h3">{signal.title}</h2>
      <OnYourWay hazard={hazard} />
      <dl className="mt-3 grid gap-1 text-body">
        {signalFacts(signal, now).map((f) => <div key={f.label} className="flex items-baseline justify-between gap-4"><dt className="text-ink-3">{f.label}</dt><dd className="text-right font-semibold">{f.value}</dd></div>)}
      </dl>
      <p className="mt-3 text-small text-ink-2">{signal.note}</p>
      {linked.map((r) => (
        <Link key={r.id} to={reportPath(r.id)} className="mt-2 flex min-h-9 items-center gap-2 rounded-sm text-small font-semibold text-ink hover:text-primary"><CategoryIcon id={r.category} size="sm" /><span className="min-w-0 flex-1 leading-snug">{r.title}</span></Link>
      ))}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-small text-ink-3"><DemoTag />{signal.kind !== 'road' && <AiTag>Simulated forecast</AiTag>}<span>Read <TimeAgo at={signal.updatedAt} className="lowercase" /></span></div>
      <Button asChild variant="secondary" size="sm" trailingIcon={ArrowRight} className="mt-3"><Link to={signalPath(signal)}>See it on the City map</Link></Button>
    </div>
  )
}

function ReportDetails({ report, hazard }: { report: Report; hazard?: RouteHazard }) {
  return (
    <div className="p-4">
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 pr-10"><SeverityBadge level={report.severity} /><StatusBadge status={report.status} /></div>
      <h2 className="mt-1 text-h3">{report.title}</h2>
      <p className="mt-1 text-small text-ink-2">{report.place}, {report.area}. <TimeAgo at={report.createdAt} /></p>
      <OnYourWay hazard={hazard} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size="sm" trailingIcon={ArrowRight}><Link to={reportPath(report.id)}>Open report</Link></Button>
        <Button asChild size="sm" variant="ghost"><Link to={mapPath(report.id)}>City map</Link></Button>
      </div>
    </div>
  )
}

const roadKinds: Report['category'][] = ['flooding', 'road', 'signal', 'safety']

interface RouteLayersProps {
  from: Place | null
  to: Place | null
  routes: RouteOption[]
  chosen: RouteOption | null
  onChoose?: (id: string) => void
  hours: LeaveIn
  /** Every road hazard in the city, or only those near these routes. */
  whole: boolean
  picked: Picked | null
  onPick: (picked: Picked | null) => void
  /** Minutes into a journey, to show where someone is. */
  at?: number
}

/** The route intelligence map: ways through the city, and what the city knows about the roads. */
export function RouteLayers({ from, to, routes, chosen, onChoose, hours, whole, picked, onPick, at }: RouteLayersProps) {
  const signals = useCity((s) => s.signals)
  const reports = useCommunity((s) => s.reports)
  const near = useMemo(() => new Set(routes.flatMap((r) => r.hazards.map((h) => h.signalId ?? h.reportId!))), [routes])
  const own = new Set(chosen?.hazards.map((h) => h.signalId ?? h.reportId!))
  const shownSignals = signals.filter((s) => (s.kind === 'flood' || s.kind === 'traffic' || s.kind === 'road') && (whole || near.has(s.id) || picked?.id === s.id) && (s.reportIds.length === 0 || s.reportIds.some((id) => reports.some((r) => r.id === id && isOpen(r)))))
  const covered = new Set(shownSignals.flatMap((s) => s.reportIds))
  const shownReports = reports.filter((r) => isOpen(r) && roadKinds.includes(r.category) && ((whole && !covered.has(r.id)) || near.has(r.id) || picked?.id === r.id))
  const toggle = (next: Picked) => onPick(picked?.id === next.id ? null : next)
  const signal = picked?.kind === 'signal' ? signals.find((s) => s.id === picked.id) : undefined
  const report = picked?.kind === 'report' ? reports.find((r) => r.id === picked.id) : undefined
  const hazardOf = (id: string) => chosen?.hazards.find((h) => (h.signalId ?? h.reportId) === id)
  const here = chosen && at !== undefined ? pointAt(chosen, at) : null

  return (
    <>
      {whole && shownSignals.map((s) => 'path' in s && <MapShape key={`road-${s.id}`} points={s.path} kind="line" className={cn(s.kind === 'traffic' ? 'shape-traffic' : 'shape-road', `level-${levelOf(signalAt(s, hours), hours ? 'soon' : 'now')}`)} onPress={() => toggle({ kind: 'signal', id: s.id })} />)}
      {routes.filter((r) => r.id !== chosen?.id).map((r) => <Way key={`other-${r.id}`} route={r} chosen={false} onPress={() => onChoose?.(r.id)} />)}
      {chosen && <Way key={`chosen-${chosen.id}`} route={chosen} chosen />}
      {chosen && from && <DoorStep place={from} path={chosen.path} />}
      {chosen && to && <DoorStep place={to} path={chosen.path} />}
      {shownSignals.map((s) => <SignalOnRoad key={s.id} signal={s} hours={hours} dim={Boolean(chosen) && !own.has(s.id)} selected={picked?.id === s.id} ends={[from, to]} onPress={() => toggle({ kind: 'signal', id: s.id })} />)}
      {shownReports.map((r) => (
        <MapMarker key={r.id} at={r.position} label={reportLabel(r)} size={REPORT_SIZE - 6} above={picked?.id === r.id ? 3200 : 1200} expanded={picked?.id === r.id || undefined} onPress={() => toggle({ kind: 'report', id: r.id })}>
          <span className={cn('block size-full', chosen && !own.has(r.id) && picked?.id !== r.id && 'opacity-60')}><ReportMarker report={r} selected={picked?.id === r.id} /></span>
        </MapMarker>
      ))}
      <Ends from={from} to={to} />
      {here && <MapMarker at={here} label="About where you are" size={26} above={4000}><span className="block size-full rounded-full border-4 border-surface bg-ink shadow-float" /></MapMarker>}
      {signal && <MapPopup key={signal.id} at={signal.at} lift={('ring' in signal ? 30 : 22) + 16} label={signal.title} onClose={() => onPick(null)}><SignalDetails signal={signal} hazard={hazardOf(signal.id)} reports={reports} /></MapPopup>}
      {report && <MapPopup key={report.id} at={report.position} lift={24} label={report.title} onClose={() => onPick(null)}><ReportDetails report={report} hazard={hazardOf(report.id)} /></MapPopup>}
    </>
  )
}

/** Chooses a spot by moving the map under a pin, which works with a thumb, a mouse and the arrow keys. */
export function SpotPicker({ asking, onDone, onCancel }: { asking: string; onDone: (at: LatLng) => void; onCancel: () => void }) {
  const map = useCityMap()
  const [lifted, setLifted] = useState(false)
  useEffect(() => {
    map.getContainer().focus({ preventScroll: true })
    const up = () => setLifted(true)
    const down = () => setLifted(false)
    // Tapping a spot brings it under the pin.
    const centre = (e: LeafletMouseEvent) => { map.panTo(e.latlng, { animate: !still() }) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    map.on('movestart', up).on('moveend', down).on('click', centre)
    document.addEventListener('keydown', onKey)
    return () => {
      map.off('movestart', up).off('moveend', down).off('click', centre)
      document.removeEventListener('keydown', onKey)
    }
  }, [map, onCancel])
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 z-[600] -translate-x-1/2 -translate-y-full">
        <MapPin size={44} strokeWidth={1.6} className={cn('fill-primary text-surface drop-shadow-lg transition-transform duration-150 ease-out', lifted && '-translate-y-2')} />
      </span>
      <div className="absolute inset-x-3 bottom-8 z-[650] mx-auto flex max-w-md flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-surface p-3 pl-4 shadow-float">
        <p role="status" className="text-body font-semibold">{asking}</p>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" icon={X} onClick={onCancel}>Cancel</Button>
          <Button size="sm" icon={Check} onClick={() => { const { lat, lng } = map.getCenter(); onDone([lat, lng]) }}>Use this spot</Button>
        </div>
      </div>
    </>
  )
}
