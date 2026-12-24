import { useState, type ReactNode } from 'react'
import { Switch as RSwitch } from 'radix-ui'
import { FORECAST_HOURS, forecastLayers, levelOf, signalLayers, signalsOn, type LayerId, type SignalLayerId } from '@/domain/city'
import { allLayers, defaultView } from '@/domain/explorer'
import type { DepartmentId } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useDirectory } from '@/store/directory'
import { AiTag, Button, DemoTag, Segmented, Select } from '../ui'
import { heatMeaning, heatOptions, layerText, signalFigure, signalIcon } from './describe'
import { useExplorer } from './Explorer'
import { HeatKey, LevelKey } from './MapControls'
import { PlaceRow } from './rows'

const FEW = 4
const isSignalLayer = (id: LayerId): id is SignalLayerId => (signalLayers as LayerId[]).includes(id)

function SignalList({ layer }: { layer: SignalLayerId }) {
  const { signals, view, select } = useExplorer()
  const [all, setAll] = useState(false)
  const items = signalsOn(layer, signals, view.when)
  if (!items.length) return <p className="text-small text-ink-3">Nothing to show. Every problem on this layer has been cleared.</p>
  return (
    <>
      <ul className="-mx-2">
        {(all ? items : items.slice(0, FEW)).map((s) => (
          <PlaceRow key={s.id} level={levelOf(s, view.when)} title={s.title} detail={signalFigure(s, view.when)} icon={signalIcon[s.kind]} selected={view.selection?.kind === 'signal' && view.selection.id === s.id} onPress={() => select({ kind: 'signal', id: s.id }, [s.at])} />
        ))}
      </ul>
      {items.length > FEW && <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)} className="-ml-3">{all ? 'Show fewer' : `Show all ${items.length}`}</Button>}
      {view.when === 'soon' && !forecastLayers.includes(layer) && <p className="mt-1 text-small text-ink-3">There is no forecast for this layer, so it shows how things are now.</p>}
      {view.when === 'soon' && forecastLayers.includes(layer) && <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ink-3"><AiTag />Expected in {FORECAST_HOURS} hours</p>}
    </>
  )
}

function HeatOptions() {
  const { view, change } = useExplorer()
  return (
    <>
      <Segmented label="What makes the map warmer" options={heatOptions} value={view.heat} onValueChange={(heat) => change({ heat })} />
      <p className="mt-2 text-small text-ink-2">{heatMeaning[view.heat]}</p>
      <div className="mt-3"><HeatKey /></div>
    </>
  )
}

function ZoneOptions() {
  const { zones, districts, view, change, select } = useExplorer()
  const departments = useDirectory((s) => s.departments)
  const own = zones.filter((z) => z.departmentId === view.zonesOf)
  return (
    <>
      <Select label="Department" options={departments.map((d) => ({ value: d.id, label: d.name }))} value={view.zonesOf} onValueChange={(id) => change({ zonesOf: id as DepartmentId, selection: view.selection?.kind === 'zone' ? null : view.selection })} />
      <ul className="-mx-2 mt-2">
        {own.map((z) => {
          const members = districts.filter((d) => z.districts.includes(d.id))
          return (
            <li key={z.id}>
              <button type="button" aria-pressed={view.selection?.kind === 'zone' && view.selection.id === z.id} onClick={() => select({ kind: 'zone', id: z.id }, members.map((d) => d.label), 12)} className="grid min-h-12 w-full rounded-md px-2 py-1.5 text-left transition-colors duration-150 hover:bg-hover aria-pressed:bg-primary-soft">
                <span className="text-body leading-snug font-semibold">{z.name}</span><span className="text-small text-ink-3">{members.map((d) => d.name).join(', ')}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-2"><DemoTag>Demo boundaries</DemoTag></div>
    </>
  )
}

function LayerRow({ id, count, children }: { id: LayerId; count?: string; children?: ReactNode }) {
  const { view, toggleLayer } = useExplorer()
  const { label, detail, icon: Icon } = layerText[id]
  const on = view.layers.includes(id)
  return (
    <li className="py-1.5">
      <div className="flex items-start gap-3 py-2">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-md transition-colors duration-150', on ? 'bg-primary text-on-primary' : 'bg-sunken text-ink-2')}><Icon size={19} aria-hidden /></span>
        <label htmlFor={`layer-${id}`} className="min-w-0 flex-1 cursor-pointer">
          <span className="flex items-baseline gap-2 text-body leading-tight font-semibold">{label}{count && <span className="tabular text-small font-normal text-ink-3">{count}</span>}</span>
          <span className="text-small text-ink-3">{detail}</span>
        </label>
        <RSwitch.Root id={`layer-${id}`} checked={on} onCheckedChange={(next) => toggleLayer(id, next)} className="relative mt-2 h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors duration-200 data-[state=checked]:bg-primary">
          <RSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-surface shadow-card transition-transform duration-200 ease-out data-[state=checked]:translate-x-[22px]" />
        </RSwitch.Root>
      </div>
      {on && children && <div className="pb-3 pl-13">{children}</div>}
    </li>
  )
}

const groups: { title: string; layers: LayerId[] }[] = [
  { title: 'From citizens', layers: ['reports', 'heat'] },
  { title: 'City readings', layers: signalLayers },
  { title: 'Areas', layers: ['pulse', 'zones'] },
]

export function LayersPanel() {
  const { shown, signals, view, change, setLayers } = useExplorer()
  const changed = view.layers.length !== defaultView.layers.length || defaultView.layers.some((l) => !view.layers.includes(l))
  const count = (id: LayerId) => (id === 'reports' ? String(shown.length) : isSignalLayer(id) ? String(signalsOn(id, signals, view.when).length) : undefined)
  return (
    <div>
      <h2 className="text-small font-semibold text-ink-2">Colour is how serious. Shape is what it is.</h2>
      <LevelKey className="mt-2" />
      <div className="mt-3 -ml-3 flex flex-wrap">
        {changed && <Button variant="ghost" size="sm" onClick={() => change({ layers: defaultView.layers, when: 'now', selection: null })}>Back to the usual layers</Button>}
        {view.layers.length > 0 && <Button variant="ghost" size="sm" onClick={() => setLayers([])}>Turn all off</Button>}
      </div>
      {groups.map((g) => (
        <section key={g.title} className="mt-5">
          <div className="flex items-center justify-between gap-3 border-b border-line pb-2"><h3 className="text-h3">{g.title}</h3>{g.title === 'City readings' && <DemoTag />}</div>
          <ul className="divide-y divide-line">
            {allLayers.filter((l) => g.layers.includes(l)).map((id) => (
              <LayerRow key={id} id={id} count={count(id)}>
                {isSignalLayer(id) ? <SignalList layer={id} /> : id === 'heat' ? <HeatOptions /> : id === 'zones' ? <ZoneOptions /> : null}
              </LayerRow>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
