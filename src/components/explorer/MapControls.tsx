import { LocateFixed, Maximize, Minus, Plus, X } from 'lucide-react'
import type { Map as LeafletMap } from 'leaflet'
import { useState } from 'react'
import { FORECAST_HOURS } from '@/domain/city'
import { activeFilters, noFilter, type FilterKey, type MapFilter } from '@/domain/explorer'
import type { LatLng } from '@/domain/geo'
import { severityMeta, severityOrder } from '@/domain/report'
import type { Severity } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useMyLocation, type LocationProblem } from '@/lib/useMyLocation'
import { useDirectory } from '@/store/directory'
import { toast } from '@/store/toast'
import { lookAt, useCityMap, useZoom } from '../map/CityMap'
import { still } from '../map/openCityMap'
import { MapMarker } from '../map/MapMarker'
import { AiTag, IconButton, Segmented, severityIcon, Tooltip } from '../ui'
import { ageOptions, stateOptions, whenOptions } from './describe'
import { useExplorer } from './Explorer'

const problems: Record<LocationProblem, string> = {
  denied: 'Location is switched off for this site. Allow it in your browser.',
  missing: 'Your device could not find where you are.',
  slow: 'Finding you took too long. Try again.',
  outside: 'You seem to be outside Karachi, so the map stayed here.',
}

export function MapButtons({ home, className }: { home: (map: LeafletMap) => void; className?: string | false | null }) {
  const map = useCityMap()
  const zoom = useZoom()
  const [here, setHere] = useState<LatLng | null>(null)
  const { find, finding } = useMyLocation({
    onFound: (position) => {
      setHere(position)
      lookAt(map, [position])
    },
    onProblem: (p) => toast.info('We could not show your location', problems[p]),
  })
  const step = (by: number) => map.setZoom(Math.round(map.getZoom()) + by, { animate: !still() })
  const button = 'rounded-none border-0'
  return (
    <>
      <div className={cn('above-cover absolute right-3 bottom-8 z-[500] grid overflow-hidden rounded-md border border-line bg-surface shadow-float', className)}>
        <Tooltip content="Zoom in" side="left"><IconButton icon={Plus} label="Zoom in" onClick={() => step(1)} disabled={zoom >= map.getMaxZoom()} className={button} /></Tooltip>
        <Tooltip content="Zoom out" side="left"><IconButton icon={Minus} label="Zoom out" onClick={() => step(-1)} disabled={zoom <= map.getMinZoom()} className={button} /></Tooltip>
        <Tooltip content="Whole city" side="left"><IconButton icon={Maximize} label="Show the whole city" onClick={() => home(map)} className={button} /></Tooltip>
        <Tooltip content="My location" side="left"><IconButton icon={LocateFixed} label="Show my location" aria-busy={finding || undefined} onClick={find} className={cn(button, here && 'text-primary', finding && 'motion-safe:animate-pulse')} /></Tooltip>
      </div>
      {here && (
        <MapMarker at={here} label="You are here" size={22} above={2000}>
          <span className="block size-full rounded-full border-4 border-surface bg-primary shadow-float" />
        </MapMarker>
      )}
    </>
  )
}

/** What each active filter says on its chip. */
export function useFilterWords() {
  const { categories, departments } = useDirectory()
  return (f: MapFilter, key: FilterKey): string => {
    switch (key) {
      case 'state': return stateOptions.find((o) => o.value === f.state)!.label
      case 'severities': return f.severities.map((s) => severityMeta[s].label).join(', ')
      case 'categories': return f.categories.length > 2 ? `${f.categories.length} kinds of problem` : f.categories.map((c) => categories.find((x) => x.id === c)?.label).join(', ')
      case 'department': return departments.find((d) => d.id === f.department)?.shortName ?? ''
      case 'area': return f.area ?? ''
      case 'age': return ageOptions.find((o) => o.value === f.age)!.label
      case 'confirmed': return `${f.confirmed} or more confirmed`
      case 'late': return 'Past target'
    }
  }
}

function FilterChips() {
  const { view, setFilter } = useExplorer()
  const words = useFilterWords()
  const keys = activeFilters(view.filter)
  if (!keys.length) return null
  return (
    <ul aria-label="Active filters" className="flex flex-wrap gap-1.5">
      {keys.map((key) => (
        <li key={key} className="flex items-center rounded-md border border-primary bg-primary-soft pl-3 text-small font-semibold text-primary-ink shadow-card">
          {words(view.filter, key)}
          <button type="button" aria-label={`Remove filter: ${words(view.filter, key)}`} onClick={() => setFilter({ [key]: noFilter[key] })} className="grid size-9 place-items-center rounded-md transition-[scale] duration-150 active:scale-95"><X size={15} aria-hidden /></button>
        </li>
      ))}
    </ul>
  )
}

export function LevelKey({ className }: { className?: string }) {
  const colour: Record<Severity, string> = { low: 'text-low', moderate: 'text-moderate', high: 'text-high', critical: 'text-critical' }
  return (
    <ul aria-label="How serious" className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-caption font-semibold text-ink-2', className)}>
      {severityOrder.map((level) => {
        const Icon = severityIcon[level]
        return <li key={level} className="flex items-center gap-1"><Icon size={14} strokeWidth={2.6} aria-hidden className={colour[level]} />{severityMeta[level].label}</li>
      })}
    </ul>
  )
}

export const HeatKey = () => (
  <div className="flex items-center gap-2 text-caption font-semibold text-ink-2">
    Some<span aria-hidden className="h-2 min-w-24 flex-1 rounded-full bg-linear-to-r from-heat-1 via-heat-2 to-heat-3" />A lot<span className="sr-only">, on the heatmap</span>
  </div>
)

/** Everything that floats over the map. */
export function MapControls({ home }: { home: (map: LeafletMap) => void }) {
  const { view, selected, setWhen } = useExplorer()
  // A phone has room for the details or the controls, not both.
  const aside = selected && selected.kind !== 'district' && 'max-sm:invisible'
  return (
    <>
      <div className={cn('pointer-events-none absolute inset-x-3 top-3 z-[500] flex flex-col items-start gap-2 *:pointer-events-auto', aside)}>
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-surface shadow-float">
          <Segmented label="Time shown" options={whenOptions} value={view.when} onValueChange={setWhen} />
          {view.when === 'soon' && <span className="flex items-center gap-2 pr-3 text-small text-ink-2 max-sm:hidden"><AiTag>Simulated AI forecast</AiTag></span>}
        </div>
        {view.when === 'soon' && <span className="sm:hidden"><AiTag>Simulated AI forecast</AiTag></span>}
        <FilterChips />
      </div>
      <div className="above-cover absolute bottom-3 left-3 z-[500] grid gap-2 rounded-md border border-line bg-surface px-3 py-2 shadow-card max-sm:hidden">
        {view.layers.includes('heat') && <HeatKey />}
        <LevelKey />
      </div>
      <MapButtons home={home} className={aside} />
      <p role="status" className="sr-only">{view.when === 'soon' ? `Showing the forecast for ${FORECAST_HOURS} hours from now` : 'Showing the city now'}</p>
    </>
  )
}
