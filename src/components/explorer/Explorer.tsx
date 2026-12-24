import type { Map as LeafletMap } from 'leaflet'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { activeSignals, forecastLayers, layerOf, type CitySignal, type District, type LayerId, type When, type Zone } from '@/domain/city'
import { bySeriousness, defaultView, filterReports, noFilter, readView, writeView, type MapFilter, type MapView, type Selection } from '@/domain/explorer'
import type { LatLng } from '@/domain/geo'
import { cityPulse, type CityPulse } from '@/domain/pulse'
import type { Report } from '@/domain/types'
import { useNow } from '@/lib/time'
import { useCity } from '@/store/city'
import { usePublicReports } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { toast } from '@/store/toast'
import { lookAt } from '../map/CityMap'
import { useInsights, type Insights } from './useInsights'

export type Selected = { kind: 'report'; report: Report } | { kind: 'signal'; signal: CitySignal } | { kind: 'district'; district: District } | { kind: 'zone'; zone: Zone }

interface Explorer {
  now: number
  /** Every report, before filters. */
  reports: Report[]
  /** Reports that pass the filters, most serious first. */
  shown: Report[]
  signals: CitySignal[]
  districts: District[]
  zones: Zone[]
  pulse: CityPulse
  insights: Insights
  view: MapView
  selected: Selected | null
  change: (next: Partial<MapView>) => void
  setFilter: (next: Partial<MapFilter>) => void
  clearFilters: () => void
  setLayers: (layers: LayerId[]) => void
  toggleLayer: (layer: LayerId, on: boolean) => void
  setWhen: (when: When) => void
  /** Opens something. `look` also moves the map there, for choices made away from the map. */
  select: (selection: Selection | null, look?: LatLng[], closest?: number) => void
  look: (points: LatLng[], closest?: number) => void
  map: LeafletMap | null
  setMap: (map: LeafletMap) => void
}

const Context = createContext<Explorer | null>(null)

export function useExplorer(): Explorer {
  const explorer = useContext(Context)
  if (!explorer) throw new Error('Map screens belong inside <ExplorerProvider>')
  return explorer
}

/** One coloured surface at a time. Two on top of each other cannot be read. */
const surfaces: LayerId[] = ['pulse', 'zones']

/**
 * Everything the map screens share. The view itself lives in the address, so any view is a link.
 * `first` is for a map inside another page: it starts from that view and leaves the address alone.
 */
export function ExplorerProvider({ first, children }: { first?: MapView; children: ReactNode }) {
  const address = useSearchParams()
  const [own, setOwn] = useState(() => writeView(first ?? defaultView))
  const [params, setParams] = first ? [own, setOwn as unknown as (typeof address)[1]] : address
  const { areas, categories, departments } = useDirectory()
  const reports = usePublicReports()
  const { signals: all, districts, zones } = useCity()
  const now = useNow()
  const [map, setMap] = useState<LeafletMap | null>(null)

  const view = useMemo(() => readView(params, { areas, categories: categories.map((c) => c.id), departments: departments.map((d) => d.id) }), [params, areas, categories, departments])
  // Two changes in one tick must both count, and the address has not caught up between them.
  const latest = useRef(view)
  useEffect(() => {
    latest.current = view
  }, [view])

  const signals = useMemo(() => activeSignals(all, reports), [all, reports])
  const shown = useMemo(() => filterReports(reports, view.filter, now).sort(bySeriousness), [reports, view.filter, now])
  const pulse = useMemo(() => cityPulse(reports, all, districts, now), [reports, all, districts, now])
  const insights = useInsights({ reports, signals, districts, departments, now })

  const selected = useMemo((): Selected | null => {
    const { selection: s } = view
    if (s?.kind === 'report') return ((report) => (report ? { kind: 'report' as const, report } : null))(reports.find((r) => r.id === s.id))
    if (s?.kind === 'signal') return ((signal) => (signal ? { kind: 'signal' as const, signal } : null))(signals.find((x) => x.id === s.id))
    if (s?.kind === 'district') return ((district) => (district ? { kind: 'district' as const, district } : null))(districts.find((d) => d.id === s.id))
    if (s?.kind === 'zone') return ((zone) => (zone ? { kind: 'zone' as const, zone } : null))(zones.find((z) => z.id === s.id))
    return null
  }, [view, reports, signals, districts, zones])

  const change = (next: Partial<MapView>) => {
    latest.current = { ...latest.current, ...next }
    setParams(writeView(latest.current), { replace: true, preventScrollReset: true, flushSync: true })
  }

  // An old link, or something repaired while its details were open.
  const lost = view.selection && !selected ? view.selection.id : null
  const told = useRef<string | null>(null)
  useEffect(() => {
    if (told.current === lost) return
    told.current = lost
    if (!lost) return
    toast.info('That is no longer on the map', 'It may have been fixed since, or the link is not complete.')
    setParams(writeView({ ...latest.current, selection: null }), { replace: true, preventScrollReset: true })
  }, [lost, setParams])

  const setLayers = (layers: LayerId[]) => {
    // Details go away together with the layer they were opened from.
    const { selection, layers: before } = latest.current
    const from: LayerId | null = selected?.kind === 'signal' ? layerOf(selected.signal.kind) : selected?.kind === 'report' ? 'reports' : selected?.kind === 'zone' ? 'zones' : null
    const hidden = from !== null && before.includes(from) && !layers.includes(from)
    change({ layers, selection: hidden ? null : selection })
  }
  const look = (points: LatLng[], closest?: number) => {
    if (map) lookAt(map, points, { closest })
  }

  const explorer: Explorer = {
    now, reports, shown, signals, districts, zones, pulse, insights, view, selected, change, setLayers, look, map, setMap,
    setFilter: (next) => change({ filter: { ...latest.current.filter, ...next } }),
    clearFilters: () => change({ filter: noFilter }),
    toggleLayer: (layer, on) => {
      const { layers } = latest.current
      const rest = layers.filter((l) => l !== layer && !(on && surfaces.includes(layer) && surfaces.includes(l)))
      setLayers(on ? [...rest, layer] : rest)
    },
    setWhen: (when) => {
      const { layers } = latest.current
      // A forecast with nothing to forecast would look broken.
      const needsLayer = when === 'soon' && !forecastLayers.some((l) => layers.includes(l))
      change({ when, layers: needsLayer ? [...layers, 'flood'] : layers })
    },
    select: (selection, points, closest) => {
      if (points) look(points, closest)
      change({ selection })
    },
  }
  return <Context.Provider value={explorer}>{children}</Context.Provider>
}
