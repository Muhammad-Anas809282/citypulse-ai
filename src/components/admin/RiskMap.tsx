import type { Map as LeafletMap } from 'leaflet'
import { Fragment, useState } from 'react'
import type { DistrictId } from '@/domain/city'
import { SPLIT_ZOOM } from '@/domain/explorer'
import type { LatLng } from '@/domain/geo'
import type { DistrictRisk, ReportCluster } from '@/domain/intelligence'
import { severityMeta } from '@/domain/report'
import { cn } from '@/lib/cn'
import { LevelKey, MapButtons } from '../explorer/MapControls'
import { ClusterMarker, clusterSize } from '../explorer/markers'
import { CityMap, lookAt } from '../map/CityMap'
import { MapMarker } from '../map/MapMarker'
import { MapShape } from '../map/MapShape'
import { useClearLift } from '../map/useClearLift'
import { AiTag } from '../ui'
import { useOffice } from './Office'

/** The built-up city, the same first view as every other map. */
const HOME: LatLng[] = [[24.796, 66.965], [24.995, 67.215]]

/** One coloured district each, with its score kept clear of the clusters. */
function Risks({ risks, busy, chosen, onChoose }: { risks: DistrictRisk[]; busy: LatLng[]; chosen: DistrictId | null; onChoose: (id: DistrictId | null) => void }) {
  const { districts } = useOffice()
  const liftFor = useClearLift(busy)
  return risks.map((r) => {
    const district = districts.find((d) => d.id === r.districtId)
    if (!district) return null
    const on = chosen === r.districtId
    const press = () => onChoose(on ? null : r.districtId)
    return (
      <Fragment key={r.districtId}>
        <MapShape points={district.ring} kind="area" behind className={cn('shape-district', `level-${r.level}`, on && 'is-selected')} onPress={press} />
        <MapMarker at={district.label} label={`District ${district.name}. Risk ${r.score} of 100, ${severityMeta[r.level].label.toLowerCase()}`} size={[92, 46]} lift={liftFor(district.label, 92, 46)} above={2200} expanded={on || undefined} onPress={press}>
          <span className={cn('grid size-full place-content-center rounded-md border-2 border-dashed border-ai bg-surface text-center leading-none shadow-card', on && 'ring-3 ring-primary')}><span className="display-face text-[1.0625rem]">{r.score}</span><span className="mt-1 text-caption font-semibold text-ink-2">{district.name}</span></span>
        </MapMarker>
      </Fragment>
    )
  })
}

/** Tomorrow's risk by district, with today's clusters on top. The dashed edge marks a forecast. */
export default function RiskMap({ risks, clusters, chosen, onChoose, onReady }: { risks: DistrictRisk[]; clusters: ReportCluster[]; chosen: DistrictId | null; onChoose: (id: DistrictId | null) => void; onReady: (map: LeafletMap) => void }) {
  const [map, setMap] = useState<LeafletMap | null>(null)
  return (
    <CityMap
      label="Map of Karachi’s districts by simulated risk for the next day. Everything on it is also listed beside it."
      start={{ points: HOME }}
      onReady={(m) => { setMap(m); onReady(m) }}
      onPressEmpty={() => onChoose(null)}
      className="h-[26rem] rounded-lg border border-line sm:h-[32rem]"
      controls={<><div className="absolute top-3 left-3 z-[500]"><AiTag>Simulated AI forecast</AiTag></div><div className="absolute bottom-3 left-3 z-[500] rounded-md border border-line bg-surface px-3 py-2 shadow-card max-sm:hidden"><LevelKey /></div><MapButtons home={(m) => lookAt(m, HOME, { closest: 12 })} /></>}
    >
      <Risks risks={risks} busy={clusters.map((c) => c.at)} chosen={chosen} onChoose={onChoose} />
      {clusters.map((c) => <MapMarker key={c.id} at={c.at} label={`${c.reports.length} reports close together near ${c.reports[0]!.area}`} size={clusterSize(c.reports.length)} above={1500} onPress={() => map && lookAt(map, c.reports.map((r) => r.position), { closest: SPLIT_ZOOM - 1 })}><ClusterMarker items={c.reports} /></MapMarker>)}
    </CityMap>
  )
}
