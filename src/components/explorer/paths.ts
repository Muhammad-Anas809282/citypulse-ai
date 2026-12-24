import { layerKinds, signalLayers, type CitySignal } from '@/domain/city'
import { defaultView, writeView } from '@/domain/explorer'

/** The city map, opened on one report. */
export const mapPath = (reportId: string) => `/citizen/map?${writeView({ ...defaultView, selection: { kind: 'report', id: reportId } })}`

/** The city map, opened on one reading with its layer switched on. */
export const signalPath = (signal: Pick<CitySignal, 'id' | 'kind'>) =>
  `/citizen/map?${writeView({ ...defaultView, layers: [...new Set([...defaultView.layers, ...signalLayers.filter((l) => layerKinds[l].includes(signal.kind))])], selection: { kind: 'signal', id: signal.id } })}`
