import type { CategoryId, DepartmentId, FirstDepartmentId } from '@/domain/types'
import type { SignalKind } from '@/domain/city'

export interface CheckStep {
  id: string
  label: string
}

const safe: CheckStep = { id: 'safe', label: 'Area made safe' }
const swept: CheckStep = { id: 'clean', label: 'Site cleaned and photo taken' }

/** What a crew ticks off on site. Demo lists, until each department brings its own. */
export const checklists: Record<CategoryId, CheckStep[]> = {
  flooding: [safe, { id: 'pump', label: 'Pump running' }, { id: 'drain', label: 'Drain mouth cleared' }, swept],
  water: [safe, { id: 'valve', label: 'Valve closed, neighbours told' }, { id: 'repair', label: 'Line repaired and tested' }, swept],
  road: [safe, { id: 'dig', label: 'Loose material removed' }, { id: 'fill', label: 'Filled, levelled and set' }, swept],
  signal: [safe, { id: 'direct', label: 'Traffic directed by hand' }, { id: 'repair', label: 'Signal tested on every side' }, swept],
  waste: [safe, { id: 'lift', label: 'Waste lifted' }, { id: 'sweep', label: 'Spot swept and washed' }, swept],
  electricity: [{ id: 'off', label: 'Supply switched off' }, safe, { id: 'repair', label: 'Fault repaired and tested' }, swept],
  streetlight: [safe, { id: 'lamp', label: 'Lamps or switch replaced' }, { id: 'test', label: 'Tested after dark' }, swept],
  safety: [safe, { id: 'close', label: 'People kept away' }, { id: 'remove', label: 'Danger removed or fixed in place' }, swept],
}

/** The city readings each department works with. */
const readings: Record<FirstDepartmentId, SignalKind[]> = {
  kwsc: ['flood', 'drain'],
  kmc: ['road'],
  sswmb: ['bin', 'drain'],
  ke: ['power'],
  traffic: ['traffic', 'road'],
  commissioner: ['flood', 'power'],
}
/** A department that was added later sees the water, which concerns everyone. */
export const readingsFor = (id: DepartmentId): SignalKind[] => readings[id as FirstDepartmentId] ?? ['flood']

/** Departments whose crews block roads, so they can put up a road notice. */
export const mayCloseRoads: DepartmentId[] = ['kwsc', 'kmc', 'traffic', 'ke']
