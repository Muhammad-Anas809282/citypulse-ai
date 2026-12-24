import { ArrowRight, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { signalLayers, signalsOn, type LayerId, type SignalLayerId } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { defaultView, writeView, type MapView } from '@/domain/explorer'
import type { LatLng } from '@/domain/geo'
import { cn } from '@/lib/cn'
import { useCity } from '@/store/city'
import { useCommunity } from '@/store/community'
import { layerText, whenOptions } from '../explorer/describe'
import { ExplorerProvider, useExplorer } from '../explorer/Explorer'
import { LevelKey, MapButtons } from '../explorer/MapControls'
import { MapLayers } from '../explorer/MapLayers'
import { SelectionPopup } from '../explorer/Popups'
import { CityMap, lookAt } from '../map/CityMap'
import { AiTag, Button, DemoTag, Segmented, Select, Skeleton } from '../ui'
import { EnterLink } from './parts'

/** The built-up city, the same first view as every other map. */
const HOME: LatLng[] = [[24.796, 66.965], [24.995, 67.215]]
const first: MapView = { ...defaultView, layers: ['reports', 'flood'] }
const offered: LayerId[] = ['reports', 'flood', 'traffic', 'power', 'pulse']

function LayerRow({ id, count, on, onPress }: { id: LayerId; count: number; on: boolean; onPress: () => void }) {
  const { label, detail, icon } = layerText[id]
  const Icon: LucideIcon = icon
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className="group flex w-full items-center gap-3.5 rounded-md px-3 py-2.5 text-left transition-[background-color,scale] duration-150 hover:bg-hover active:scale-[0.985] aria-pressed:bg-primary-soft max-lg:w-auto max-lg:shrink-0 max-lg:border max-lg:border-line max-lg:py-2"
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-md transition-colors duration-150 max-lg:size-7 max-lg:bg-transparent', on ? 'bg-primary text-on-primary max-lg:text-primary-ink' : 'bg-sunken text-ink-3')}><Icon size={20} aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className={cn('block text-body leading-snug font-semibold whitespace-nowrap', on && 'text-primary-ink')}>{label}</span><span className="block text-small text-ink-2 max-lg:hidden">{detail}</span></span>
      <span className={cn('tabular text-body font-semibold max-lg:hidden', on ? 'text-primary-ink' : 'text-ink-3')}>{count}</span>
    </button>
  )
}

function Preview() {
  const { view, reports, signals, districts, toggleLayer, setWhen, setMap, map, look, select } = useExplorer()
  const countOf = (id: LayerId) => (id === 'reports' ? reports.filter(isOpen).length : id === 'pulse' ? districts.length : signalLayers.includes(id as SignalLayerId) ? signalsOn(id as SignalLayerId, signals, view.when).length : 0)
  const goTo = (id: string) => {
    const district = districts.find((d) => d.id === id)
    select(null)
    if (district) look([district.label], 13)
    else if (map) lookAt(map, HOME, { closest: 12 })
  }
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface lg:grid lg:grid-cols-[21rem_minmax(0,1fr)]">
      <div className="flex flex-col p-3 lg:p-4">
        <div role="group" aria-label="Layers on the map" className="flex gap-2 lg:grid lg:gap-1 max-lg:-mx-3 max-lg:overflow-x-auto max-lg:px-3 max-lg:pb-3 max-lg:[scrollbar-width:none]">
          {offered.map((id) => <LayerRow key={id} id={id} count={countOf(id)} on={view.layers.includes(id)} onPress={() => toggleLayer(id, !view.layers.includes(id))} />)}
        </div>
        <div className="mt-auto grid gap-3 border-t border-line pt-4 lg:p-3 lg:pt-5">
          <Select label="Go to a district" defaultValue="all" onValueChange={goTo} options={[{ value: 'all', label: 'All of Karachi' }, ...districts.map((d) => ({ value: d.id, label: d.name }))]} />
          <Button asChild variant="secondary" trailingIcon={ArrowRight}><EnterLink to={`/citizen/map?${writeView(view)}`}>Open this on the full map</EnterLink></Button>
        </div>
      </div>
      <CityMap
        label="Map of Karachi. Move with the arrow keys, zoom with plus and minus."
        start={{ points: HOME }}
        onReady={(m) => {
          // The wheel belongs to the page here. The buttons and a double press still zoom.
          m.scrollWheelZoom.disable()
          setMap(m)
        }}
        onPressEmpty={() => view.selection && select(null)}
        className="h-[30rem] border-line max-lg:border-t lg:h-[42rem] lg:border-l"
        controls={
          <>
            <div className="absolute top-3 left-3 z-[500] flex flex-wrap items-center gap-2 rounded-md bg-surface shadow-float">
              <Segmented label="Time shown" options={whenOptions} value={view.when} onValueChange={setWhen} />
              {view.when === 'soon' && <span className="pr-3 max-sm:hidden"><AiTag>Simulated AI forecast</AiTag></span>}
            </div>
            <div className="absolute bottom-3 left-3 z-[500] flex items-center gap-4 rounded-md border border-line bg-surface px-3 py-2 shadow-card max-sm:hidden"><LevelKey /><DemoTag /></div>
            <MapButtons home={(m) => lookAt(m, HOME, { closest: 12 })} />
          </>
        }
      >
        <MapLayers />
        <SelectionPopup />
      </CityMap>
    </div>
  )
}

/** The real map of the platform, with a handful of its layers. */
export default function MapPreview() {
  const { status, load } = useCity()
  const ready = useCommunity((s) => s.status === 'ready')
  useEffect(() => {
    void load()
  }, [load])
  if (status === 'error') return <p className="rounded-xl border border-line bg-surface p-6 text-body text-ink-2">The map did not load. <Button size="sm" variant="ghost" onClick={load}>Try again</Button></p>
  if (status !== 'ready' || !ready) return <Skeleton className="h-[42rem] rounded-xl" />
  return <ExplorerProvider first={first}><Preview /></ExplorerProvider>
}
