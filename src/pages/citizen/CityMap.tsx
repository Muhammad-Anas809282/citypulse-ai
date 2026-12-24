import { RefreshCw } from 'lucide-react'
import type { Map as LeafletMap } from 'leaflet'
import { useEffect, useState } from 'react'
import { CommunityGate } from '@/components/community/parts'
import { ExplorerProvider, useExplorer } from '@/components/explorer/Explorer'
import { FiltersPanel } from '@/components/explorer/FiltersPanel'
import { LayersPanel } from '@/components/explorer/LayersPanel'
import { MapControls } from '@/components/explorer/MapControls'
import { MapLayers } from '@/components/explorer/MapLayers'
import { SelectionPopup } from '@/components/explorer/Popups'
import { PulsePanel } from '@/components/explorer/PulsePanel'
import { ReportsPanel } from '@/components/explorer/ReportsPanel'
import { CityMap as Canvas, lookAt } from '@/components/map/CityMap'
import { MapScreen, useMapSheet } from '@/components/map/MapScreen'
import { MapScreenWaiting } from '@/components/map/MapScreenWaiting'
import { Button, Card, DemoTag, EmptyState, Tabs } from '@/components/ui'
import { activeFilters } from '@/domain/explorer'
import type { LatLng } from '@/domain/geo'
import { useCity } from '@/store/city'

/** The built-up city, which is far smaller than the administrative one. */
const HOME: LatLng[] = [[24.796, 66.965], [24.995, 67.215]]
/** Where the map was left, so coming back from a report does not start over. */
let lastCamera: { centre: LatLng; zoom: number } | null = null

function Explorer() {
  const { view, selected, select, shown, pulse, map, setMap } = useExplorer()
  const sheet = useMapSheet('low')
  const [tab, setTab] = useState('pulse')
  // A link to one place opens there. Otherwise carry on where the person was.
  const [start] = useState(() => {
    if (selected?.kind === 'report') return { centre: selected.report.position, zoom: 15 }
    if (selected?.kind === 'signal') return { centre: selected.signal.at, zoom: 14 }
    return lastCamera ?? { points: HOME }
  })
  const districtId = selected?.kind === 'district' ? selected.district.id : null
  useEffect(() => {
    if (districtId) setTab('pulse')
  }, [districtId])
  // A place opens on the map, a district opens in the panel. The sheet goes where the answer is.
  const opened = selected ? `${selected.kind} ${view.selection?.id}` : null
  const { setHeight, showMap } = sheet
  useEffect(() => {
    if (!opened) return
    if (opened.startsWith('district')) setHeight('half')
    else showMap()
  }, [opened, setHeight, showMap])

  const onReady = (made: LeafletMap) => {
    setMap(made)
    made.on('moveend', () => {
      const { lat, lng } = made.getCenter()
      lastCamera = { centre: [lat, lng], zoom: made.getZoom() }
    })
  }
  const filters = activeFilters(view.filter).length

  return (
    <MapScreen
      title="City map"
      tag={<DemoTag />}
      summary={`${shown.length} ${shown.length === 1 ? 'report' : 'reports'}. Pulse score ${pulse.score}`}
      label="Map details"
      sheet={sheet}
      map={map}
      canvas={(
        <Canvas
          label="Map of Karachi. Move with the arrow keys, zoom with plus and minus. Everything on it is also listed in the panel."
          start={start}
          onReady={onReady}
          onPressEmpty={() => view.selection && select(null)}
          controls={<MapControls home={(m) => lookAt(m, HOME, { closest: 12 })} />}
        >
          <MapLayers />
          <SelectionPopup />
        </Canvas>
      )}
    >
      <Tabs
        label="Map details"
        value={tab}
        onValueChange={setTab}
        items={[
          { value: 'pulse', label: 'Pulse', content: <PulsePanel /> },
          { value: 'layers', label: 'Layers', content: <LayersPanel /> },
          { value: 'filters', label: 'Filters', count: filters || undefined, content: <FiltersPanel /> },
          { value: 'reports', label: 'Reports', count: shown.length, content: <ReportsPanel /> },
        ]}
      />
    </MapScreen>
  )
}

export default function CityMap() {
  const { status, load } = useCity()
  useEffect(() => {
    void load()
  }, [load])
  if (status === 'error') {
    return (
      <div className="p-4 sm:p-6">
        <Card><EmptyState heading="h1" icon={RefreshCw} title="The city map did not load" action={<Button onClick={load}>Try again</Button>}>Check your connection, then try again.</EmptyState></Card>
      </div>
    )
  }
  return (
    <CommunityGate fallback={<MapScreenWaiting />}>
      {status === 'ready' ? <ExplorerProvider><Explorer /></ExplorerProvider> : <MapScreenWaiting />}
    </CommunityGate>
  )
}
