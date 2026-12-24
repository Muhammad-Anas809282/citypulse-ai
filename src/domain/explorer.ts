import type { DistrictId, LayerId, When } from './city'
import { isOpen } from './community'
import { toPixels, type LatLng } from './geo'
import { severityOrder, targetState } from './report'
import type { CategoryId, DepartmentId, Report, Severity } from './types'

/** What the map shows, and how that is written in the address so any view can be shared. */

/* ---------- Filters ---------- */

export type AgeFilter = 'any' | 'day' | 'three-days' | 'week'
export type StateFilter = 'open' | 'closed' | 'all'

export interface MapFilter {
  state: StateFilter
  severities: Severity[]
  categories: CategoryId[]
  department: DepartmentId | null
  area: string | null
  age: AgeFilter
  /** Least number of people who confirmed it. */
  confirmed: number
  /** Only reports past their target time. */
  late: boolean
}

export const noFilter: MapFilter = { state: 'open', severities: [], categories: [], department: null, area: null, age: 'any', confirmed: 0, late: false }

const DAY = 86_400_000
const maxAge: Record<AgeFilter, number> = { any: Infinity, day: DAY, 'three-days': 3 * DAY, week: 7 * DAY }
export const ages = Object.keys(maxAge) as AgeFilter[]
export const confirmedSteps = [0, 10, 50]

export const isLate = (report: Report, now: number, targets?: Record<Severity, number>) => isOpen(report) && targetState(report, now, targets).kind === 'late'

/** An empty list means any. */
const allows = <T>(list: T[], value: T) => list.length === 0 || list.includes(value)

export const filterReports = (reports: Report[], f: MapFilter, now: number) =>
  reports.filter(
    (r) =>
      (f.state === 'all' || (f.state === 'open') === isOpen(r)) &&
      allows(f.severities, r.severity) &&
      allows(f.categories, r.category) &&
      (!f.department || r.departmentId === f.department) &&
      (!f.area || r.area === f.area) &&
      now - r.createdAt <= maxAge[f.age] &&
      r.confirmCount >= f.confirmed &&
      (!f.late || isLate(r, now)),
  )

export type FilterKey = keyof MapFilter
/** Which filters differ from the default view. */
export const activeFilters = (f: MapFilter): FilterKey[] =>
  (Object.keys(noFilter) as FilterKey[]).filter((key) => {
    const value = f[key]
    return Array.isArray(value) ? value.length > 0 : value !== noFilter[key]
  })

/* ---------- The view, kept in the address ---------- */

export type Selection = { kind: 'report' | 'signal'; id: string } | { kind: 'district'; id: DistrictId } | { kind: 'zone'; id: string }
export type HeatMode = 'danger' | 'confirmed' | 'waiting'

export interface MapView {
  layers: LayerId[]
  when: When
  heat: HeatMode
  /** Whose zones the boundary layer draws. */
  zonesOf: DepartmentId
  filter: MapFilter
  selection: Selection | null
}

export const allLayers: LayerId[] = ['reports', 'heat', 'flood', 'traffic', 'roads', 'waste', 'power', 'pulse', 'zones']
export const defaultView: MapView = { layers: ['reports', 'flood'], when: 'now', heat: 'danger', zonesOf: 'kwsc', filter: noFilter, selection: null }

const selectionKinds = ['report', 'signal', 'district', 'zone'] as const
const list = (value: string | null) => value?.split(',').filter(Boolean) ?? []
const pick = <T extends string>(value: string | null, options: readonly T[], fallback: T) => options.find((o) => o === value) ?? fallback

interface Known {
  areas: string[]
  categories: CategoryId[]
  departments: DepartmentId[]
}

/** Reads a view from an address. Anything unknown is ignored, so an old or hand-typed link still opens. */
export function readView(p: URLSearchParams, known: Known): MapView {
  const layers = p.get('layers')
  const kind = selectionKinds.find((k) => p.get(k))
  const area = p.get('area')
  return {
    layers: layers === null ? defaultView.layers : allLayers.filter((l) => list(layers).includes(l)),
    when: pick(p.get('when'), ['now', 'soon'], 'now'),
    heat: pick(p.get('heat'), ['danger', 'confirmed', 'waiting'], 'danger'),
    zonesOf: pick(p.get('zones'), known.departments, defaultView.zonesOf),
    filter: {
      state: pick(p.get('state'), ['open', 'closed', 'all'], 'open'),
      severities: severityOrder.filter((s) => list(p.get('severity')).includes(s)),
      categories: known.categories.filter((c) => list(p.get('category')).includes(c)),
      department: known.departments.find((d) => d === p.get('department')) ?? null,
      area: area && known.areas.includes(area) ? area : null,
      age: pick(p.get('age'), ages, 'any'),
      confirmed: confirmedSteps.find((n) => String(n) === p.get('confirmed')) ?? 0,
      late: p.get('late') === '1',
    },
    selection: kind ? ({ kind, id: p.get(kind)! } as Selection) : null,
  }
}

/** Writes only what differs from the default view, so links stay short. */
export function writeView(v: MapView): URLSearchParams {
  const p = new URLSearchParams()
  const { filter: f, selection } = v
  const same = v.layers.length === defaultView.layers.length && defaultView.layers.every((l) => v.layers.includes(l))
  if (!same) p.set('layers', allLayers.filter((l) => v.layers.includes(l)).join(',') || 'none')
  if (v.when !== 'now') p.set('when', v.when)
  if (v.heat !== 'danger') p.set('heat', v.heat)
  if (v.zonesOf !== defaultView.zonesOf) p.set('zones', v.zonesOf)
  if (f.state !== 'open') p.set('state', f.state)
  if (f.severities.length) p.set('severity', f.severities.join(','))
  if (f.categories.length) p.set('category', f.categories.join(','))
  if (f.department) p.set('department', f.department)
  if (f.area) p.set('area', f.area)
  if (f.age !== 'any') p.set('age', f.age)
  if (f.confirmed) p.set('confirmed', String(f.confirmed))
  if (f.late) p.set('late', '1')
  if (selection) p.set(selection.kind, selection.id)
  return p
}

/* ---------- Grouping markers ---------- */

export interface Cluster<T> {
  id: string
  at: LatLng
  items: T[]
}

/** From here on, streets are wide enough on screen for every report to stand alone. */
export const SPLIT_ZOOM = 16

/**
 * Groups points that would overlap at this zoom. Items keep their order of importance: the first
 * item in the list becomes the centre of its group, so a serious report never drifts.
 */
export function clusterPoints<T extends { id: string; position: LatLng }>(items: T[], zoom: number, reach = 40): Cluster<T>[] {
  const groups: { centre: [number, number]; items: T[] }[] = []
  for (const item of items) {
    const [x, y] = toPixels(item.position, zoom)
    const near = zoom >= SPLIT_ZOOM ? undefined : groups.find((g) => Math.hypot(g.centre[0] - x, g.centre[1] - y) < reach)
    if (near) near.items.push(item)
    else groups.push({ centre: [x, y], items: [item] })
  }
  return groups.map((g) => ({ id: g.items.map((i) => i.id).join('+'), at: g.items[0]!.position, items: g.items }))
}

export const bySeriousness = (a: Report, b: Report) =>
  severityOrder.indexOf(b.severity) - severityOrder.indexOf(a.severity) || b.confirmCount - a.confirmCount || b.createdAt - a.createdAt

/* ---------- Heat ---------- */

const danger: Record<Severity, number> = { low: 0.15, moderate: 0.35, high: 0.7, critical: 1 }

/** How strongly one report warms the map, from 0 to 1. */
export function heatOf(report: Report, mode: HeatMode, now: number): number {
  if (mode === 'danger') return danger[report.severity]
  if (mode === 'confirmed') return Math.min(1, Math.log10(1 + report.confirmCount) / 2)
  return Math.min(1, 0.1 + (now - report.createdAt) / (4 * DAY))
}
