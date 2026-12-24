import { activeSignals, type CitySignal, type District, type Zone } from '@/domain/city'
import type { Category, Department, Report } from '@/domain/types'
import { out } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { ReportDoc } from '../../core/docs'

/** What the readings are worked out from, in the shapes the rules know. Only what everybody may see goes in. */

export const openOnes = { status: { $nin: ['confirmed', 'rejected'] } } as const
/** Nothing here reads photos, or needs to know who wrote what. */
const light = { media: 0, authorId: 0, triage: 0, location: 0 } as const
const leftOut: Pick<Report, 'media' | 'authorId'> = { media: [], authorId: '' }
export const asReport = (doc: Partial<ReportDoc>): Report => ({ ...leftOut, ...out(doc as ReportDoc) })

export const categoriesOf = async (deps: Deps): Promise<Category[]> => (await deps.on('categories').find().toArray()).map(out)
export const zonesOf = async (deps: Deps, departmentId: string): Promise<Zone[]> => (await deps.on('zones').find({ departmentId }).toArray()).map(out)
const signalsOf = async (deps: Deps): Promise<CitySignal[]> => (await deps.on('signals').find().toArray()).map(({ source: _, ...s }) => out(s) as unknown as CitySignal)

export async function openCity(deps: Deps): Promise<{ docs: Partial<ReportDoc>[]; reports: Report[]; signals: CitySignal[] }> {
  const [docs, signals] = await Promise.all([deps.on('reports').find({ visibility: 'public', ...openOnes }, { projection: light }).toArray(), signalsOf(deps)])
  const reports = docs.map(asReport)
  return { docs, reports, signals: activeSignals(signals, reports) }
}
export async function wholeCity(deps: Deps) {
  const [city, districts, departments] = await Promise.all([openCity(deps), deps.on('districts').find({}, { projection: { border: 0 } }).toArray(), deps.on('departments').find().toArray()])
  return { ...city, districts: districts.map((d) => out(d) as unknown as District), departments: departments.map((d) => out(d) as Department) }
}
