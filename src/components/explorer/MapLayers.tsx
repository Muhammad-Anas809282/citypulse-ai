import { Fragment, useMemo } from 'react'
import { layerKinds, levelOf, rank, signalLayers, zoneBorder, type CitySignal, type LayerId, type When } from '@/domain/city'
import { clusterPoints, heatOf, type Selection } from '@/domain/explorer'
import { middleOf } from '@/domain/geo'
import { pulseBand } from '@/domain/pulse'
import { cn } from '@/lib/cn'
import { lookAt, useCityMap, useZoom } from '../map/CityMap'
import { HeatLayer } from '../map/HeatLayer'
import { MapMarker } from '../map/MapMarker'
import { MapShape } from '../map/MapShape'
import { signalFigure, signalName } from './describe'
import { useExplorer } from './Explorer'
import { ClusterMarker, clusterLabel, clusterSize, REPORT_SIZE, ReportMarker, reportLabel, SignalMarker, signalSize } from './markers'

/** From here on there is room for figures beside the icons. */
const DETAIL_ZOOM = 13
/** How far a reading floats above its point: clear of its own coloured area, and of a citizen report in the same spot. */
export const liftOf = (signal: CitySignal, layers: LayerId[]) => ('ring' in signal || layers.includes('reports') ? 38 : 0)

const chosen = (selection: Selection | null, kind: Selection['kind'], id: string) => selection?.kind === kind && selection.id === id

function Reports() {
  const { shown, view, selected, select } = useExplorer()
  const map = useCityMap()
  const zoom = useZoom()
  const open = selected?.kind === 'report' ? selected.report : null
  const visible = view.layers.includes('reports')
  // The chosen report always stands alone, even when a filter or a cluster would hide it.
  const groups = useMemo(() => clusterPoints(visible ? shown.filter((r) => r.id !== open?.id) : [], zoom), [visible, shown, zoom, open?.id])
  // One list, so opening a report changes its marker instead of replacing it, and focus stays put.
  const markers = open ? [...groups, { id: open.id, at: open.position, items: [open] }] : groups
  return (
    <>
      {markers.map(({ id, at, items }) => {
        const [first] = items
        if (items.length === 1 && first) {
          const chosenOne = first.id === open?.id
          return (
            <MapMarker key={id} at={at} label={reportLabel(first)} size={REPORT_SIZE} above={chosenOne ? 3000 : 1000 + rank(first.severity) * 100} expanded={chosenOne || undefined} onPress={() => select(chosenOne ? null : { kind: 'report', id: first.id })}>
              <ReportMarker report={first} selected={chosenOne} />
            </MapMarker>
          )
        }
        return (
          <MapMarker key={id} at={at} label={clusterLabel(items)} size={clusterSize(items.length)} above={1500} onPress={() => lookAt(map, items.map((r) => r.position), { closest: 16 })}>
            <ClusterMarker items={items} />
          </MapMarker>
        )
      })}
    </>
  )
}

const shapeOf: Record<CitySignal['kind'], string> = { flood: 'shape-flood', power: 'shape-power', traffic: 'shape-traffic', road: 'shape-road', drain: 'shape-drain', bin: '' }

/** One reading: its shape on the ground, and a marker when it matters. */
export function Signal({ signal, when, selected, detailed, lift, onPress }: { signal: CitySignal; when: When; selected: boolean; detailed: boolean; lift: number; onPress: () => void }) {
  const level = levelOf(signal, when)
  const className = cn(shapeOf[signal.kind], `level-${level}`, selected && 'is-selected')
  // Roads and drains in good shape stay unlabelled, so the eye goes to the ones that are not.
  const labelled = selected || detailed || level !== 'low' || signal.kind === 'bin' || signal.kind === 'power'
  return (
    <>
      {'path' in signal && <MapShape points={signal.path} kind="line" className="shape-casing" />}
      {'path' in signal && <MapShape points={signal.path} kind="line" className={className} onPress={onPress} />}
      {'ring' in signal && <MapShape points={signal.ring} kind="area" className={className} onPress={onPress} />}
      {labelled && (
        <MapMarker at={signal.at} label={`${signalName[signal.kind]}. ${signal.title}. ${signalFigure(signal, when)}`} size={signalSize(signal, when, detailed || selected)} lift={lift} above={selected ? 2900 : rank(level) * 100} expanded={selected || undefined} onPress={onPress}>
          <SignalMarker signal={signal} when={when} detailed={detailed || selected} selected={selected} />
        </MapMarker>
      )}
    </>
  )
}

/** Areas first, then lines, then points, so nothing small is buried. */
const drawOrder: CitySignal['kind'][] = ['flood', 'power', 'drain', 'traffic', 'road', 'bin']

function Signals() {
  const { signals, view, selected, select } = useExplorer()
  const zoom = useZoom()
  const kinds = signalLayers.filter((l) => view.layers.includes(l)).flatMap((l) => layerKinds[l])
  const openId = selected?.kind === 'signal' ? selected.signal.id : null
  const visible = signals.filter((s) => kinds.includes(s.kind) || s.id === openId).sort((a, b) => drawOrder.indexOf(a.kind) - drawOrder.indexOf(b.kind))
  return visible.map((s) => (
    <Signal key={s.id} signal={s} when={view.when} selected={s.id === openId} detailed={zoom >= DETAIL_ZOOM} lift={liftOf(s, view.layers)} onPress={() => select(s.id === openId ? null : { kind: 'signal', id: s.id })} />
  ))
}

function Districts() {
  const { districts, pulse, view, select } = useExplorer()
  return districts.map((d) => {
    const { score } = pulse.districts[d.id]
    const band = pulseBand(score)
    const selected = chosen(view.selection, 'district', d.id)
    const open = () => select(selected ? null : { kind: 'district', id: d.id })
    return (
      <Fragment key={d.id}>
        <MapShape points={d.ring} kind="area" behind className={cn('shape-district', `level-${band.level}`, selected && 'is-selected')} onPress={open} />
        <MapMarker at={d.label} label={`District ${d.name}. Pulse score ${score}, ${band.label.toLowerCase()}`} size={[92, 46]} above={2200} expanded={selected || undefined} onPress={open}>
          <span className={cn('grid size-full place-content-center rounded-md border-2 border-(--level) bg-surface text-center leading-none shadow-card', `level-${band.level}`, selected && 'ring-3 ring-primary')}>
            <span className="display-face text-[1.0625rem]">{score}</span>
            <span className="mt-1 text-caption font-semibold text-ink-2">{d.name}</span>
          </span>
        </MapMarker>
      </Fragment>
    )
  })
}

function Zones() {
  const { zones, districts, view, select } = useExplorer()
  const own = useMemo(
    () => zones.filter((z) => z.departmentId === view.zonesOf).map((zone) => {
      const members = districts.filter((d) => zone.districts.includes(d.id))
      return { zone, members, borders: zoneBorder(zone, districts), at: middleOf(members.map((d) => d.label)) }
    }),
    [zones, districts, view.zonesOf],
  )
  return own.map(({ zone, members, borders, at }) => {
    const selected = chosen(view.selection, 'zone', zone.id)
    const open = () => select(selected ? null : { kind: 'zone', id: zone.id })
    return (
      <Fragment key={zone.id}>
        {members.map((d) => <MapShape key={d.id} points={d.ring} kind="area" behind className={cn('shape-inner', selected && 'is-selected')} onPress={open} />)}
        {borders.map((line, i) => <MapShape key={`${zone.id}-${i}`} points={line} kind="line" className="shape-border" />)}
        <MapMarker at={at} label={`${zone.name}. ${members.map((d) => d.name).join(' and ')}`} size={[20 + zone.name.length * 7.4, 30]} above={-500} expanded={selected || undefined} onPress={open}>
          <span className={cn('grid size-full place-items-center rounded-md bg-primary px-2 text-small font-bold whitespace-nowrap text-on-primary shadow-card', selected && 'ring-3 ring-surface')}>{zone.name}</span>
        </MapMarker>
      </Fragment>
    )
  })
}

function Heat() {
  const { shown, view, now } = useExplorer()
  const points = useMemo(() => shown.map((r) => ({ at: r.position, heat: heatOf(r, view.heat, now) })), [shown, view.heat, now])
  return <HeatLayer points={points} />
}

/** The outline of a district picked from the list, for when the score layer is off. */
function ChosenDistrict() {
  const { selected, view } = useExplorer()
  if (selected?.kind !== 'district' || view.layers.includes('pulse')) return null
  return <MapShape points={selected.district.ring} kind="line" className="shape-chosen" />
}

/** Every layer that is switched on. Goes inside a CityMap. */
export function MapLayers() {
  const { layers } = useExplorer().view
  return (
    <>
      {layers.includes('pulse') && <Districts />}
      {layers.includes('zones') && <Zones />}
      {layers.includes('heat') && <Heat />}
      <ChosenDistrict />
      <Signals />
      <Reports />
    </>
  )
}
