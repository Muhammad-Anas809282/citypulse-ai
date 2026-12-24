import type { Map as LeafletMap } from 'leaflet'
import { ArrowLeft, ArrowRight, HardHat, Radio, Split } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DeskGate, useDesk, type Job } from '@/components/department/Desk'
import { PassDialog } from '@/components/department/dialogs'
import { PriorityMark, StageBadge, TargetClock } from '@/components/department/parts'
import { jobPath, officersPath } from '@/components/department/paths'
import { lateText, plural } from '@/components/department/words'
import { signalFacts, signalIcon, signalName } from '@/components/explorer/describe'
import { LevelKey, MapButtons } from '@/components/explorer/MapControls'
import { Signal } from '@/components/explorer/MapLayers'
import { ClusterMarker, clusterLabel, clusterSize, REPORT_SIZE, ReportMarker, reportLabel } from '@/components/explorer/markers'
import { PlaceRow } from '@/components/explorer/rows'
import { CityMap as Canvas, lookAt, useCityMap, useZoom } from '@/components/map/CityMap'
import { MapMarker } from '@/components/map/MapMarker'
import { MapScreen, useMapSheet } from '@/components/map/MapScreen'
import { MapScreenWaiting } from '@/components/map/MapScreenWaiting'
import { MapPopup } from '@/components/map/MapPopup'
import { MapShape } from '@/components/map/MapShape'
import { useClearLift } from '@/components/map/useClearLift'
import { MediaImage } from '@/components/media/MediaImage'
import { AiTag, Avatar, Button, DemoTag, SeverityBadge, Switch } from '@/components/ui'
import { readingsFor } from '@/config/work'
import { districtName, levelOf, rank, zoneBorder, type CitySignal, type Zone } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { clusterPoints } from '@/domain/explorer'
import { middleOf, type LatLng } from '@/domain/geo'
import { loadOf, mayMove, targetAt, type Officer } from '@/domain/operations'
import { cn } from '@/lib/cn'
import { useCategory, useDirectory } from '@/store/directory'

/** The built-up city, the same first view as the citizens' map. */
const HOME: LatLng[] = [[24.796, 66.965], [24.995, 67.215]]
type Picked = { kind: 'report' | 'officer' | 'signal'; id: string }

const labelWidth = (zone: Zone) => 20 + zone.name.length * 7.4
/** `busy` holds the places of other markers. A zone's name moves up or down to stay clear of them. */
function Zones({ zones, chosen, busy, onPick }: { zones: Zone[]; chosen: string | null; busy: LatLng[]; onPick: (id: string) => void }) {
  const { districts } = useDesk()
  const zoom = useZoom()
  const liftFor = useClearLift(busy)
  const drawn = useMemo(() => zones.map((zone) => {
    const members = districts.filter((d) => zone.districts.includes(d.id))
    return { zone, members, borders: zoneBorder(zone, districts), at: middleOf(members.map((d) => d.label)) }
  }), [zones, districts])
  return drawn.map(({ zone, members, borders, at }) => {
    const selected = zone.id === chosen
    return (
      <Fragment key={zone.id}>
        {members.map((d) => <MapShape key={d.id} points={d.ring} kind="area" behind className={cn('shape-inner', selected && 'is-selected')} onPress={() => onPick(zone.id)} />)}
        {borders.map((line, i) => <MapShape key={`${zone.id}-${i}`} points={line} kind="line" className="shape-border" />)}
        {/* Up close the borders say enough, and the name would sit on top of the reports. */}
        {zoom < 13.5 && (
          <MapMarker at={at} label={`${zone.name}. ${members.map((d) => d.name).join(' and ')}`} size={[labelWidth(zone), 30]} lift={liftFor(at, labelWidth(zone), 30)} above={-500} expanded={selected || undefined} onPress={() => onPick(zone.id)}>
            <span className={cn('grid size-full place-items-center rounded-md bg-primary px-2 text-small font-bold whitespace-nowrap text-on-primary shadow-card', selected && 'ring-3 ring-surface')}>{zone.name}</span>
          </MapMarker>
        )}
      </Fragment>
    )
  })
}

function Reports({ jobs, picked, onPick }: { jobs: Job[]; picked: Picked | null; onPick: (p: Picked | null) => void }) {
  const map = useCityMap()
  const zoom = useZoom()
  const openId = picked?.kind === 'report' ? picked.id : null
  const open = jobs.find((j) => j.report.id === openId)?.report
  const groups = useMemo(() => clusterPoints(jobs.map((j) => j.report).filter((r) => r.id !== openId), zoom), [jobs, zoom, openId])
  const markers = open ? [...groups, { id: open.id, at: open.position, items: [open] }] : groups
  return markers.map(({ id, at, items }) => {
    const [first] = items
    if (items.length > 1 || !first) return <MapMarker key={id} at={at} label={clusterLabel(items)} size={clusterSize(items.length)} above={1500} onPress={() => lookAt(map, items.map((r) => r.position), { closest: 16 })}><ClusterMarker items={items} /></MapMarker>
    const on = first.id === openId
    return <MapMarker key={id} at={at} label={reportLabel(first)} size={REPORT_SIZE} above={on ? 3000 : 1000 + rank(first.severity) * 100} expanded={on || undefined} onPress={() => onPick(on ? null : { kind: 'report', id: first.id })}><ReportMarker report={first} selected={on} /></MapMarker>
  })
}

function Crews({ officers, picked, onPick }: { officers: Officer[]; picked: Picked | null; onPick: (p: Picked | null) => void }) {
  return officers.map((o) => {
    const on = picked?.kind === 'officer' && picked.id === o.id
    return (
      <MapMarker key={o.id} at={o.at} label={`${o.name}, ${o.post}`} size={34} above={on ? 2900 : 900} expanded={on || undefined} onPress={() => onPick(on ? null : { kind: 'officer', id: o.id })}>
        <span className={cn('relative grid size-full place-items-center rounded-full border-2 border-primary bg-surface shadow-card', on && 'ring-3 ring-primary')}><Avatar name={o.name} size="sm" className="bg-transparent text-primary-ink" /></span>
      </MapMarker>
    )
  })
}

function ReportCard({ job, onPass }: { job: Job; onPass: () => void }) {
  const { report } = job
  const category = useCategory(report.category)
  const cover = report.media[0]
  return (
    <>
      {cover && <div className="h-20 sm:h-28"><MediaImage media={cover} /></div>}
      <div className="p-4 pt-3">
        <div className="flex items-start gap-3 pr-8"><PriorityMark score={job.priority.score} size="sm" /><h2 className="text-h3">{report.title}</h2></div>
        <div className="mt-2 flex flex-wrap items-center gap-2"><SeverityBadge level={report.severity} /><StageBadge stage={job.stage} /></div>
        <p className="mt-2 text-small text-ink-2">{report.place}. {category?.label}{job.officer && `, with ${job.officer.name}`}.</p>
        <TargetClock report={report} className="mt-2" />
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Button asChild size="sm" trailingIcon={ArrowRight}><Link to={jobPath(report.id)}>Open the job</Link></Button>
          {mayMove(report.status, 'under_review') && <Button size="sm" variant="secondary" icon={Split} onClick={onPass}>Belongs elsewhere</Button>}
        </div>
      </div>
    </>
  )
}

function OfficerPopup({ officer }: { officer: Officer }) {
  const { jobs, zones } = useDesk()
  const own = jobs.filter((j) => j.order?.officerId === officer.id && (j.stage === 'planned' || j.stage === 'on_site'))
  return (
    <div className="p-4">
      <div className="flex items-center gap-3 pr-10"><Avatar name={officer.name} /><div className="leading-tight"><h2 className="text-h3">{officer.name}</h2><p className="text-small text-ink-3">{officer.post}</p></div></div>
      <p className="mt-3 text-small text-ink-2">{zones.find((z) => z.id === officer.zoneId)?.name}. {plural(own.length, 'job')} of {officer.capacity}.</p>
      {own.length > 0 && <ul className="mt-2 grid gap-1 border-t border-line pt-2">{own.map((j) => <li key={j.report.id}><Link to={jobPath(j.report.id)} className="block rounded-sm py-1 text-small leading-snug font-semibold hover:text-primary">{j.report.title}</Link></li>)}</ul>}
      <div className="mt-3 flex flex-wrap items-center gap-2"><Button asChild size="sm" variant="secondary"><Link to={officersPath(officer.id)}>Officer details</Link></Button><DemoTag>Demo position</DemoTag></div>
    </div>
  )
}

function ReadingPopup({ signal }: { signal: CitySignal }) {
  const { now, jobs } = useDesk()
  const Icon = signalIcon[signal.kind]
  const linked = jobs.filter((j) => signal.reportIds.includes(j.report.id) && isOpen(j.report))
  return (
    <div className="p-4">
      <p className="flex min-h-9 items-center gap-2 pr-10 text-small font-semibold text-ink-2"><Icon size={17} aria-hidden />{signalName[signal.kind]}</p>
      <h2 className="mt-1 mb-2 text-h3">{signal.title}</h2>
      <SeverityBadge level={levelOf(signal)} />
      <dl className="mt-3 grid gap-1 text-body">{signalFacts(signal, now).map((f) => <div key={f.label} className="flex justify-between gap-4"><dt className="text-ink-3">{f.label}</dt><dd className="text-right font-semibold">{f.value}</dd></div>)}</dl>
      <p className="mt-2 text-small text-ink-2">{signal.note}</p>
      {linked.length > 0 && <ul className="mt-3 grid gap-1 border-t border-line pt-2">{linked.map((j) => <li key={j.report.id}><Link to={jobPath(j.report.id)} className="block rounded-sm py-1 text-small font-semibold hover:text-primary">{j.report.title}</Link></li>)}</ul>}
      <div className="mt-3 flex flex-wrap gap-2"><DemoTag />{(signal.kind === 'flood' || signal.kind === 'traffic') && <AiTag>Simulated forecast</AiTag>}</div>
    </div>
  )
}

function Panel({ zone, onZone, picked, onReport, crews, setCrews, readings, setReadings }: { zone: Zone | null; onZone: (id: string | null) => void; picked: Picked | null; onReport: (job: Job) => void; crews: boolean; setCrews: (on: boolean) => void; readings: boolean; setReadings: (on: boolean) => void }) {
  const { department, zones, districts, jobs, officers, now } = useDesk()
  const categories = useDirectory((s) => s.categories)
  const open = jobs.filter((j) => isOpen(j.report))
  const inside = open.filter((j) => !zone || j.zone?.id === zone.id)
  const strangers = open.filter((j) => categories.find((c) => c.id === j.report.category)?.departmentId !== department.id)
  const staff = officers.filter((o) => o.zoneId === zone?.id)
  const row = (j: Job) => <PlaceRow key={j.report.id} level={j.report.severity} title={j.report.title} detail={<>{j.report.area}{j.late && <span className="font-semibold text-critical-ink">, {lateText(now - targetAt(j.report))}</span>}</>} selected={picked?.kind === 'report' && picked.id === j.report.id} onPress={() => onReport(j)} />
  return (
    <div>
      <p className="text-small text-ink-2">{plural(open.length, 'open report')} in {plural(zones.length, 'zone')} of {department.shortName}.</p>
      <div className="mt-3 divide-y divide-line border-y border-line">
        <Switch label="Officers on shift" checked={crews} onCheckedChange={setCrews} />
        <Switch label="City readings" detail={readingsFor(department.id).map((k) => signalName[k].toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase())} checked={readings} onCheckedChange={setReadings} />
      </div>
      {strangers.length > 0 && !zone && <section className="mt-5"><h2 className="text-h3">May belong elsewhere</h2><p className="text-small text-ink-2">Another department usually handles this kind of problem.</p><ul className="-mx-2 mt-1">{strangers.map(row)}</ul></section>}
      {zone ? (
        <section className="mt-4">
          <Button variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3" onClick={() => onZone(null)}>All zones</Button>
          <h2 className="mt-1 text-h2">{zone.name}</h2>
          <p className="text-small text-ink-2">Covers {districts.filter((d) => zone.districts.includes(d.id)).map(districtName).join(', ')}.</p>
          <h3 className="mt-4 text-h3">Open reports</h3>
          {inside.length ? <ul className="-mx-2 mt-1">{inside.map(row)}</ul> : <p className="mt-1 text-body text-ink-2">Nothing is open here.</p>}
          <h3 className="mt-4 text-h3">Officers</h3>
          {staff.length ? <ul className="mt-2 grid gap-3">{staff.map((o) => <li key={o.id} className="flex items-center gap-2.5"><Avatar name={o.name} size="sm" /><span className="min-w-0 flex-1 leading-tight"><Link to={officersPath(o.id)} className="hit relative rounded-sm text-body font-semibold hover:text-primary">{o.name}</Link><span className="block text-small text-ink-3">{o.onShift ? `${loadOf(o.id, jobs)} of ${o.capacity} jobs` : 'Off shift'}</span></span></li>)}</ul> : <p className="mt-1 text-body text-ink-2">No officer is based here. Crews come from the next zone.</p>}
        </section>
      ) : (
        <section className="mt-5">
          <h2 className="text-h3">Zones</h2>
          <ul className="mt-2 grid gap-2">
            {zones.map((z) => {
              const own = open.filter((j) => j.zone?.id === z.id)
              const late = own.filter((j) => j.late).length
              const on = officers.filter((o) => o.zoneId === z.id && o.onShift).length
              return (
                <li key={z.id}>
                  <button type="button" onClick={() => onZone(z.id)} className="group flex w-full items-center gap-3 rounded-md border border-line p-3 text-left transition-[border-color,scale] duration-150 ease-out hover:border-primary active:scale-[0.99]">
                    <span className="display-face tabular w-8 shrink-0 text-center text-[1.375rem] leading-none">{own.length}</span>
                    <span className="min-w-0 flex-1"><span className="block text-body leading-snug font-semibold">{z.name}</span><span className="block text-small text-ink-3">{on ? `${plural(on, 'officer')} on shift` : 'No officer on shift'}{late > 0 && <span className="font-semibold text-critical-ink">, {late} late</span>}</span></span>
                    <ArrowRight size={16} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

function Screen() {
  const { zones, jobs, officers, signals, districts, department } = useDesk()
  const [params, setParams] = useSearchParams()
  const [map, setMap] = useState<LeafletMap | null>(null)
  const sheet = useMapSheet('low')
  const { showMap } = sheet
  const linked = jobs.find((j) => j.report.id === params.get('report'))
  const [picked, setPicked] = useState<Picked | null>(linked ? { kind: 'report', id: linked.report.id } : null)
  const [passing, setPassing] = useState<Job | null>(null)
  const [crews, setCrews] = useState(true)
  const [readings, setReadings] = useState(false)
  const zone = zones.find((z) => z.id === params.get('zone')) ?? null
  const [start] = useState(() => (linked ? { centre: linked.report.position, zoom: 14 } : { points: HOME }))

  const shown = useMemo(() => jobs.filter((j) => (isOpen(j.report) || j.report.id === linked?.report.id) && (!zone || j.zone?.id === zone.id)), [jobs, zone, linked])
  const onShift = officers.filter((o) => o.onShift && (!zone || o.zoneId === zone.id))
  const measured = readings ? signals.filter((s) => readingsFor(department.id).includes(s.kind)) : []
  const pickZone = (id: string | null) => {
    setPicked(null)
    setParams(id ? { zone: id } : {}, { replace: true, preventScrollReset: true })
    if (!map) return
    const target = zones.find((z) => z.id === id)
    // Whole districts reach far into the hills, so the camera follows the places people know.
    const points = target ? [...jobs.filter((j) => j.zone?.id === id && isOpen(j.report)).map((j) => j.report.position), ...districts.filter((d) => target.districts.includes(d.id)).map((d) => d.label)] : HOME
    lookAt(map, points, { closest: 13 })
  }
  const showReport = (job: Job) => {
    setPicked({ kind: 'report', id: job.report.id })
    if (!map) return
    lookAt(map, [job.report.position], { closest: 14 })
  }
  const job = picked?.kind === 'report' ? jobs.find((j) => j.report.id === picked.id) : undefined
  const officer = picked?.kind === 'officer' ? onShift.find((o) => o.id === picked.id) : undefined
  const signal = picked?.kind === 'signal' ? measured.find((s) => s.id === picked.id) : undefined
  const close = () => setPicked(null)
  // Details open on the map, so on a phone the sheet makes room for them.
  useEffect(() => {
    if (picked) showMap()
  }, [picked, showMap])
  const open = jobs.filter((j) => isOpen(j.report)).length
  return (
    <>
      <MapScreen
        title="Jurisdiction map"
        tag={<DemoTag>Demo boundary</DemoTag>}
        summary={`${plural(open, 'open report')} in ${zone ? zone.name : plural(zones.length, 'zone')}`}
        label="Zones and reports"
        sheet={sheet}
        map={map}
        canvas={(
      <Canvas
        label={`Map of ${department.shortName} zones and reports. Move with the arrow keys, zoom with plus and minus. Everything on it is also listed in the panel.`}
        start={start}
        onReady={setMap}
        onPressEmpty={close}
        controls={(
          <>
            <div className={cn('above-cover absolute bottom-3 left-3 z-[500] grid gap-2 rounded-md border border-line bg-surface px-3 py-2 shadow-card max-sm:hidden')}>
              <LevelKey />
              {(crews || readings) && <p className="flex gap-3 text-caption font-semibold text-ink-2">{crews && <span className="flex items-center gap-1"><HardHat size={14} aria-hidden className="text-primary" />Officer</span>}{readings && <span className="flex items-center gap-1"><Radio size={14} aria-hidden className="text-ink-3" />City reading</span>}</p>}
            </div>
            <MapButtons home={(m) => lookAt(m, HOME, { closest: 12 })} className={picked && 'max-sm:invisible'} />
          </>
        )}
      >
        <Zones zones={zones} chosen={zone?.id ?? null} busy={[...shown.map((j) => j.report.position), ...(crews ? onShift.map((o) => o.at) : [])]} onPick={(id) => pickZone(id === zone?.id ? null : id)} />
        {measured.map((s) => <Signal key={s.id} signal={s} when="now" selected={signal?.id === s.id} detailed={false} lift={'ring' in s ? 38 : 0} onPress={() => setPicked(signal?.id === s.id ? null : { kind: 'signal', id: s.id })} />)}
        {crews && <Crews officers={onShift} picked={picked} onPick={setPicked} />}
        <Reports jobs={shown} picked={picked} onPick={setPicked} />
        {job && <MapPopup key={job.report.id} at={job.report.position} lift={26} label={job.report.title} onClose={close}><ReportCard job={job} onPass={() => setPassing(job)} /></MapPopup>}
        {officer && <MapPopup key={officer.id} at={officer.at} lift={22} label={officer.name} onClose={close}><OfficerPopup officer={officer} /></MapPopup>}
        {signal && <MapPopup key={signal.id} at={signal.at} lift={'ring' in signal ? 54 : 16} label={signal.title} onClose={close}><ReadingPopup signal={signal} /></MapPopup>}
      </Canvas>
        )}
      >
        <Panel zone={zone} onZone={pickZone} picked={picked} onReport={showReport} crews={crews} setCrews={setCrews} readings={readings} setReadings={setReadings} />
      </MapScreen>
      {passing && <PassDialog job={passing} open onOpenChange={(on) => { if (!on) { setPassing(null); close() } }} />}
    </>
  )
}


export default function Jurisdiction() {
  return <DeskGate fallback={<MapScreenWaiting />}><Screen /></DeskGate>
}
