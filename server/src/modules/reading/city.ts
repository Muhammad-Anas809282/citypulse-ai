import { z } from 'zod'
import type { CitySignal, RoadSignal, SignalKind } from '@/domain/city'
import { disputeReasons } from '@/domain/report'
import { DAY, figuresOf, recordOf } from '@/domain/performance'
import { cityToday, type CityToday } from '@/domain/showcase'
import type { Deps } from '../../core/deps'
import type { StaffDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { toArea } from '../../core/geo'
import { currentPlatform } from '../../core/platform'
import { withAuthors } from '../../core/views'
import type { Who } from '../../core/who'
import { reportsFor } from './feed'

/** The city's own lists, map, rules and figures. Each answer names its fields, so what a document gains later stays here. */

const pick = <T extends object>(from: T, keys: readonly string[]): Partial<T> =>
  Object.fromEntries(keys.map((k) => [k, from[k as keyof T]]).filter(([, value]) => value !== undefined)) as Partial<T>

/* ---------- Directory ---------- */

export async function directory(deps: Deps, viewer: Who) {
  const [areas, categories, departments, staff] = await Promise.all([
    deps.on('areas').find().toArray(),
    deps.on('categories').find().toArray(),
    deps.on('departments').find().toArray(),
    // Who works here is told to colleagues only.
    viewer.kind === 'staff' ? deps.on('staff').find({ revokedAt: null }).toArray() : ([] as StaffDoc[]),
  ])
  // Never the work email, the powers or the second factor.
  const person = (s: StaffDoc) => ({ id: s._id, staffNo: s.staffNo, name: s.name, title: s.title })
  return {
    areas: areas.map((a) => a._id),
    categories: categories.map(({ _id, label, example, departmentId }) => ({ id: _id, label, example, departmentId })),
    departments: departments.map(({ _id, name, shortName, remit }) => ({ id: _id, name, shortName, remit })),
    officials: staff.filter((s) => s.role === 'official').map((s) => ({ ...person(s), departmentId: s.departmentId, zoneId: s.zoneId })),
    admins: staff.filter((s) => s.role === 'admin').map(person),
  }
}

/* ---------- City ---------- */

const shared = ['kind', 'title', 'area', 'at', 'note', 'updatedAt', 'reportIds'] as const
const readingsOf = {
  flood: ['ring', 'depthCm'],
  traffic: ['path', 'usualKmh', 'speedKmh', 'km'],
  road: ['path', 'hazard', 'until', 'shut'],
  drain: ['path', 'blocked'],
  bin: ['full', 'daysWaiting'],
  power: ['ring', 'homes', 'planned', 'startedAt', 'backAt'],
} satisfies Record<SignalKind, string[]>

export const PulseQuery = z.strictObject({ days: z.coerce.number().int().min(1).max(365).default(90) })

export async function pulseHistory(deps: Deps, days: number) {
  const newest = await deps.on('pulseDays').find().sort({ at: -1 }).limit(days).toArray()
  return newest.reverse().map(({ at, scores }) => ({ at, scores }))
}

/** Readings and road notices still up. One that only speaks of reports someone may not see is left out for them. */
async function signalsFor(deps: Deps, viewer: Who): Promise<CitySignal[]> {
  const [measured, notices] = await Promise.all([deps.on('signals').find().toArray(), deps.on('roadNotices').find({ takenDownAt: null }).toArray()])
  const all = [
    ...measured.map((s) => ({ ...pick(s as unknown as CitySignal, [...shared, ...readingsOf[s.kind]]), id: s._id }) as CitySignal),
    ...notices.map((n) => ({ ...pick(n as unknown as RoadSignal, [...shared, ...readingsOf.road]), id: n._id, kind: 'road' }) as RoadSignal),
  ]
  const named = [...new Set(all.flatMap((s) => s.reportIds))]
  const seen = new Set((await reportsFor(deps, viewer, { _id: { $in: named } }).project<{ _id: string }>({ _id: 1 }).toArray()).map((r) => r._id))
  return all.flatMap((s) => {
    const reportIds = s.reportIds.filter((id) => seen.has(id))
    return s.reportIds.length && !reportIds.length ? [] : [{ ...s, reportIds }]
  })
}

const zoneList = async (deps: Deps) => (await deps.on('zones').find().toArray()).map(({ _id, departmentId, name, districts }) => ({ id: _id, departmentId, name, districts }))

export async function city(deps: Deps, viewer: Who) {
  const [districts, zones, signals, history] = await Promise.all([deps.on('districts').find().toArray(), zoneList(deps), signalsFor(deps, viewer), pulseHistory(deps, 90)])
  return { districts: districts.map(({ _id, name, label, ring }) => ({ id: _id, name, label, ring })), zones, signals, pulseHistory: history }
}

/* ---------- Rules and settings ---------- */

export async function publicPlatform(deps: Deps) {
  const [{ rules, settings }, zones] = await Promise.all([currentPlatform(deps), zoneList(deps)])
  const { announcement, signUps, newReports, alerts, sure, readComments, staffHours, journeyDays } = settings
  return {
    rules: pick(rules, ['points', 'targets', 'wade']),
    settings: { announcement, signUps, newReports, alerts, sure, readComments, staffHours, journeyDays },
    // The zones as they are now, so a change by an administrator arrives with the rules.
    zones: zones.length ? zones : null,
  }
}

/* ---------- Today ---------- */

async function countToday(deps: Deps): Promise<CityToday> {
  const now = deps.now()
  // Counted as a guest sees it, so the figures are the same for everyone and give nothing away.
  const [docs, { rules }] = await Promise.all([
    reportsFor(deps, { kind: 'guest' }).project({ status: 1, history: 1, createdAt: 1, severity: 1, category: 1, departmentId: 1 }).toArray(),
    currentPlatform(deps),
  ])
  const reports = docs.map((d) => ({ ...d, id: String(d._id) })) as unknown as Parameters<typeof cityToday>[0]
  const records = reports.map((r) => recordOf(r, undefined, '', disputeReasons))
  // "On target" is measured against the targets in force, not the ones the city started with.
  return { ...cityToday(reports, records, now), month: figuresOf(records, { from: now - 28 * DAY, to: now }, rules.targets) }
}

const FRESH = 60_000

/** The public page's figures, counted at most once a minute however many ask. */
export function todayCounter(deps: Deps) {
  let kept: { at: number; figures: Promise<CityToday> } | null = null
  return () => {
    const now = deps.now()
    if (!kept || now - kept.at >= FRESH || now < kept.at) {
      const mine = { at: now, figures: countToday(deps) }
      kept = mine
      // A failure is not kept for a minute.
      mine.figures.catch(() => { if (kept === mine) kept = null })
    }
    return kept.figures
  }
}

/* ---------- Map ---------- */

const MOST_ON_MAP = 500

/** `west,south,east,north`, the usual order of a bounding box. */
export const MapQuery = z.strictObject({ bbox: z.string().max(100) })

export async function onMap(deps: Deps, viewer: Who, bbox: string) {
  const parts = bbox.split(',').map((p) => (p.trim() ? Number(p) : NaN))
  const [west = NaN, south = NaN, east = NaN, north = NaN] = parts
  const sound = parts.length === 4 && parts.every(Number.isFinite) && west >= -180 && east <= 180 && south >= -90 && north <= 90 && west < east && south < north && east - west <= 10 && north - south <= 10
  if (!sound) throw refuse.invalid('That part of the map could not be read.', { bbox: 'Give west,south,east,north.' })
  const view = toArea([[south, west], [south, east], [north, east], [north, west]])
  const docs = await reportsFor(deps, viewer, { location: { $geoWithin: { $geometry: view } } }).sort({ createdAt: -1 }).limit(MOST_ON_MAP).toArray()
  return withAuthors(deps, docs, viewer)
}
