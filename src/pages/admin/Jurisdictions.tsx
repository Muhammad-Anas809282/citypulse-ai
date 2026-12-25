import type { Map as LeafletMap } from 'leaflet'
import { ArrowRight, Check, Merge, Plus, Save, TriangleAlert } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { LeaveGuard } from '@/components/admin/LeaveGuard'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { plural } from '@/components/admin/words'
import { MapButtons } from '@/components/explorer/MapControls'
import { CityMap as Canvas, lookAt } from '@/components/map/CityMap'
import { MapMarker } from '@/components/map/MapMarker'
import { MapScreen, useMapSheet } from '@/components/map/MapScreen'
import { MapScreenWaiting } from '@/components/map/MapScreenWaiting'
import { MapShape } from '@/components/map/MapShape'
import { Alert, Button, ChipGroup, DemoTag, Dialog, Field, Input, Select } from '@/components/ui'
import { zoneBorder, type DistrictId, type Zone } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { middleOf, type LatLng } from '@/domain/geo'
import type { DepartmentId } from '@/domain/types'
import { addZone, giveDistrict, mergeZone, renameZone, zoneChanges, zoneProblems, zonesReady } from '@/domain/zones'
import { cn } from '@/lib/cn'
import { useLast } from '@/lib/useLast'
import { afterSaving, saveZones } from '@/store/admin'
import { toast } from '@/store/toast'

/** The built-up city, the same first view as every other map. */
const HOME: LatLng[] = [[24.796, 66.965], [24.995, 67.215]]

/** Offices as they are being drawn. Pressing a district gives it to the chosen office. */
function Boundaries({ own, chosen, onDistrict, onZone }: { own: Zone[]; chosen: Zone | undefined; onDistrict: (id: DistrictId) => void; onZone: (id: string) => void }) {
  const { districts } = useOffice()
  const drawn = useMemo(() => own.filter((z) => z.districts.length).map((zone) => ({ zone, borders: zoneBorder(zone, districts), at: middleOf(districts.filter((d) => zone.districts.includes(d.id)).map((d) => d.label)) })), [own, districts])
  const holder = (id: DistrictId) => own.find((z) => z.districts.includes(id))
  return (
    <>
      {districts.map((d) => {
        const zone = holder(d.id)
        return <MapShape key={d.id} points={d.ring} kind="area" behind className={cn(zone ? 'shape-inner' : 'shape-gap', zone && zone.id === chosen?.id && 'is-selected')} onPress={() => onDistrict(d.id)} />
      })}
      {drawn.map(({ zone, borders, at }) => (
        <Fragment key={zone.id}>
          {borders.map((line, i) => <MapShape key={`${zone.id}-${i}`} points={line} kind="line" className="shape-border" />)}
          <MapMarker at={at} label={`${zone.name}. Choose this office`} size={[24 + zone.name.length * 7.4, 30]} lift={26} above={500} expanded={zone.id === chosen?.id || undefined} onPress={() => onZone(zone.id)}>
            <span className={cn('grid size-full place-items-center rounded-md px-2 text-small font-bold whitespace-nowrap shadow-card', zone.id === chosen?.id ? 'bg-primary text-on-primary ring-3 ring-surface' : 'border-2 border-primary bg-surface text-primary-ink')}>{zone.name}</span>
          </MapMarker>
        </Fragment>
      ))}
      {districts.map((d) => {
        const zone = holder(d.id)
        const mine = zone && zone.id === chosen?.id
        return (
          <MapMarker key={d.id} at={d.label} label={`${d.name}, with ${zone?.name ?? 'no office'}. ${mine || !chosen ? '' : `Give it to ${chosen.name}`}`} size={[20 + d.name.length * 7.6, 26]} above={zone ? 100 : 900} onPress={() => onDistrict(d.id)}>
            <span className={cn('flex size-full items-center justify-center gap-1 rounded-sm border bg-surface px-1.5 text-caption font-semibold', zone ? 'border-line-strong text-ink-2' : 'border-critical text-critical-ink')}>{!zone && <TriangleAlert size={12} aria-hidden />}{d.name}</span>
          </MapMarker>
        )
      })}
    </>
  )
}

function Editor({ departmentId, saved, onDepartment }: { departmentId: DepartmentId; saved: Zone[]; onDepartment: (id: DepartmentId) => void }) {
  const { departments, districts, published, officers, districtOf, zones: all } = useOffice()
  const [own, setOwn] = useState(saved)
  const [chosenId, setChosen] = useState(saved[0]?.id)
  const [moves, setMoves] = useState<Record<string, string>>({})
  const [closing, setClosing] = useState<Zone | null>(null)
  const [into, setInto] = useState('')
  const closingName = useLast(closing)?.name
  const [asking, setAsking] = useState<DepartmentId | null>(null)
  const [map, setMap] = useState<LeafletMap | null>(null)
  const sheet = useMapSheet()
  const department = departments.find((d) => d.id === departmentId)!
  const chosen = own.find((z) => z.id === chosenId)
  const problems = zoneProblems(own, departmentId, districts)
  const changes = zoneChanges(saved, own, districts)
  const dirty = changes.length > 0
  const name = (id: DistrictId) => districts.find((d) => d.id === id)?.name ?? id
  const openIn = (z: Zone) => published.filter((r) => r.departmentId === departmentId && isOpen(r) && z.districts.includes(districtOf(r)!)).length
  const crewsAt = (id: string) => officers.filter((o) => (moves[o.zoneId] ?? o.zoneId) === id).length
  const reset = () => { setOwn(saved); setMoves({}); setChosen(saved[0]?.id) }

  const give = (id: DistrictId) => {
    if (!chosen) return void toast.info('Choose an office first', 'Then press the districts it should cover.')
    if (chosen.districts.includes(id)) return
    setOwn((z) => giveDistrict(z, chosen.id, id))
  }
  const add = () => {
    // Names are numbered, so two new offices never start out the same.
    let n = own.length + 1
    while (own.some((z) => z.name === `${department.shortName} office ${n}`)) n++
    const next = addZone(own, departmentId, `${department.shortName} office ${n}`)
    setOwn(next.zones)
    setChosen(next.id)
    // It opens at the end of the list, which may be out of sight.
    requestAnimationFrame(() => document.getElementById(`office-${next.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  const close = () => {
    if (!closing || !into) return
    setOwn((z) => mergeZone(z, closing.id, into))
    // Crews that were already moved here have to move along.
    setMoves((m) => ({ ...Object.fromEntries(Object.entries(m).map(([from, to]) => [from, to === closing.id ? into : to])), [closing.id]: into }))
    setChosen(into)
    setClosing(null)
  }
  const save = () => {
    if (!saveZones([...all.filter((z) => z.departmentId !== departmentId), ...own], departmentId, moves)) return
    setMoves({})
    afterSaving(() => toast.success('The new boundaries are in force', `${department.shortName} sees every report in its new office.`))
  }
  const change = (id: DepartmentId) => (dirty ? setAsking(id) : onDepartment(id))
  return (
    <>
      <LeaveGuard when={dirty} />
      <MapScreen
        title="Jurisdictions"
        tag={<DemoTag>Demo boundaries</DemoTag>}
        summary={dirty ? 'Changes not saved yet' : chosen ? `Press a district to give it to ${chosen.name}` : department.name}
        label="Offices"
        sheet={sheet}
        map={map}
        className="lg:grid-cols-[minmax(0,1fr)_25rem]"
        canvas={(
      <Canvas
        label={`Map of ${department.shortName} offices. Every district can also be given to an office from the panel.`}
        start={{ points: HOME }}
        onReady={setMap}
        controls={<>{chosen && <p className="absolute top-3 left-3 z-[500] max-w-[calc(100%-1.5rem)] rounded-md border border-line bg-surface px-3 py-2 text-small shadow-card">Press a district to give it to <strong>{chosen.name}</strong></p>}<MapButtons home={(m) => lookAt(m, HOME, { closest: 12 })} /></>}
      >
        <Boundaries own={own} chosen={chosen} onDistrict={give} onZone={setChosen} />
      </Canvas>
        )}
        footer={(
          <>
          {dirty ? <ul className="mb-3 grid max-h-32 gap-1 overflow-y-auto text-small">{changes.map((c) => <li key={c.label + c.after}><span className="font-semibold">{c.label}:</span> <s className="text-ink-3">{c.before}</s> {c.after}</li>)}</ul> : <p className="mb-3 text-small text-ink-3">These are the boundaries in force.</p>}
          <div className="flex gap-2"><Button icon={Save} disabled={!dirty || !zonesReady(problems)} onClick={save}>Save boundaries</Button><Button variant="ghost" disabled={!dirty} onClick={reset}>Undo</Button></div>
          </>
        )}
      >
          <Select label="Department" value={departmentId} onValueChange={change} options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          {problems.gaps.length > 0 && <div className="mt-4"><Alert tone="critical" title={`${problems.gaps.map(name).join(' and ')} ${problems.gaps.length === 1 ? 'has' : 'have'} no office`}>Reports from there would reach nobody.</Alert></div>}
          {(problems.empty.length > 0 || problems.sameName.length > 0) && <div className="mt-3"><Alert tone="warning" title="Something is not finished">{[problems.empty.length > 0 && `${problems.empty.map((z) => z.name).join(' and ')} ${problems.empty.length === 1 ? 'covers' : 'cover'} no district.`, problems.sameName.length > 0 && 'Every office needs its own name.'].filter(Boolean).join(' ')}</Alert></div>}
          <div className="mt-5 mb-2 flex items-center justify-between gap-3"><h2 className="text-h3">{plural(own.length, 'office')}</h2><Button size="sm" variant="secondary" icon={Plus} onClick={add}>Add an office</Button></div>
          <ul className="grid gap-2">
            {own.map((z) => {
              const on = z.id === chosenId
              return (
                <li key={z.id} id={`office-${z.id}`} className={cn('rounded-md border transition-colors duration-150', on ? 'border-primary bg-primary-soft/40 ring-1 ring-primary' : 'border-line')}>
                  <button type="button" aria-expanded={on} onClick={() => { setChosen(z.id); if (map && z.districts.length) lookAt(map, districts.filter((d) => z.districts.includes(d.id)).map((d) => d.label), { closest: 12 }) }} className="group flex w-full items-center gap-3 p-3 text-left">
                    <span className="min-w-0 flex-1"><span className="block text-body leading-snug font-semibold">{z.name || 'No name yet'}</span><span className="block text-small text-ink-3">{z.districts.length ? z.districts.map(name).join(', ') : 'No district yet'}. {plural(crewsAt(z.id), 'officer')}, {plural(openIn(z), 'open report')}</span></span>
                    {on ? <Check size={17} aria-hidden className="shrink-0 text-primary" /> : <ArrowRight size={16} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />}
                  </button>
                  {on && (
                    <div className="grid gap-4 px-3 pb-4">
                      <Field label="Name"><Input value={z.name} maxLength={40} onChange={(e) => setOwn((list) => renameZone(list, z.id, e.target.value))} /></Field>
                      <div><p className="mb-1.5 text-small font-semibold">Districts</p><ChipGroup label={`Districts of ${z.name}`} options={districts.map((d) => ({ value: d.id, label: d.name }))} value={z.districts} onValueChange={(next) => next.filter((id) => !z.districts.includes(id)).forEach((id) => setOwn((list) => giveDistrict(list, z.id, id)))} /><p className="mt-2 text-small text-ink-3">Choosing one takes it from the office that has it.</p></div>
                      {own.length > 1 && <div><Button size="sm" variant="ghost" icon={Merge} className="-ml-3" onClick={() => { setInto(own.find((o) => o.id !== z.id)!.id); setClosing(z) }}>Close this office</Button></div>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
      </MapScreen>
      <Dialog open={closing !== null} onOpenChange={(on) => !on && setClosing(null)} title={`Close ${closingName}?`} description="Its districts and officers go to another office. Nothing is final until you save." footer={<><Button variant="ghost" onClick={() => setClosing(null)}>Cancel</Button><Button onClick={close}>Close it</Button></>}>
        <Field label="Everything goes to"><Select value={into} onValueChange={setInto} options={own.filter((z) => z.id !== closing?.id).map((z) => ({ value: z.id, label: z.name }))} /></Field>
      </Dialog>
      <Dialog open={asking !== null} onOpenChange={(on) => !on && setAsking(null)} title="Change department without saving?" description={`Your changes to ${department.shortName} will be lost.`} footer={<><Button variant="ghost" onClick={() => setAsking(null)}>Stay here</Button><Button variant="danger" onClick={() => onDepartment(asking!)}>Leave them</Button></>} />
    </>
  )
}

function Screen() {
  const { departments, zones } = useOffice()
  const [params, setParams] = useSearchParams()
  const id = departments.find((d) => d.id === params.get('department'))?.id ?? departments[0]!.id
  const saved = useMemo(() => zones.filter((z) => z.departmentId === id), [zones, id])
  // A saved change starts the editor again from what is now in force.
  return <Editor key={`${id}-${saved.map((z) => `${z.id}${z.name}${z.districts.join()}`).join()}`} departmentId={id} saved={saved} onDepartment={(next) => setParams({ department: next }, { replace: true, preventScrollReset: true })} />
}

export default function Jurisdictions() {
  return <OfficeGate fallback={<MapScreenWaiting />}><Screen /></OfficeGate>
}
