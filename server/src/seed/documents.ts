import type { Zone } from '@/domain/city'
import { districtAt } from '@/domain/city'
import { isHeld, isPublic } from '@/domain/community'
import { can, capabilities, type Capability } from '@/domain/access'
import { defaultRules, defaultSettings, mailDomain, refusalOf } from '@/domain/platform'
import type { MediaAsset, Report } from '@/domain/types'
import { seedTravel } from '@/data/commutes'
import { seedCommunity } from '@/data/community'
import { districts } from '@/data/geo/districts'
import { areas, categories, departments } from '@/data/karachi'
import { seedModelRuns } from '@/data/modelRuns'
import { seedOperations } from '@/data/operations'
import { admins, roster, seedPlatform } from '@/data/platform'
import { seedPulseHistory, seedSignals, zones } from '@/data/signals'
import { officials, seedOfficers } from '@/data/staff'
import type { Name, ReportDoc, Schema, Stored, Visibility } from '../core/docs'
import { toArea, toPoint } from '../core/geo'

/**
 * The website's own seed files, turned into documents. Nothing here touches a database, so the same
 * `now` always gives the same documents.
 */
export type Documents = { [N in Name]?: Schema[N][] }

const DAY = 86_400_000
const KARACHI_OFFSET = 5 * 3_600_000

const stored = <T extends { id: string }>({ id, ...rest }: T) => ({ _id: id, ...rest }) as unknown as Stored<T>

/** Held waits for a moderator. A report a department declined stays public: only a moderator's refusal hides it. */
export const visibilityOf = (report: Pick<Report, 'status' | 'triage' | 'history' | 'authorId'>): Visibility =>
  isHeld(report) ? 'held' : isPublic(report, null) ? 'public' : 'refused'

/** What any database needs before anyone can use it. No people and nothing invented about the city's problems. */
export function referenceDocuments(now: number) {
  return {
    departments: departments.map((d) => stored(d)),
    categories: categories.map(({ id, ...c }) => ({ _id: id, ...c })),
    areas: areas.map((name) => ({ _id: name })),
    districts: districts.map(({ id, name, label, ring }) => ({ _id: id, name, label, ring, border: toArea(ring) })),
    zones: zones.map((z: Zone) => stored(z)),
    platform: [{ _id: 'platform' as const, version: 1, rules: defaultRules, settings: defaultSettings, changedBy: 'setup', at: now }],
  } satisfies Documents
}

/** Every power an administrator's role allows. */
export const adminPowers = (Object.keys(capabilities) as Capability[]).filter((c) => can('admin', c))

/** `Sana Baloch` becomes `sana.baloch`. Only ever used with addresses that cannot exist. */
const mailName = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '.')

function staffDocuments(): Schema['staff'][] {
  return [
    ...officials.map(({ id, departmentId, ...o }) => {
      const department = departments.find((d) => d.id === departmentId)!
      return { _id: id, ...o, departmentId, role: 'official' as const, workEmail: `${mailName(o.name)}@${mailDomain(department)}`, powers: [], revokedAt: null }
    }),
    ...admins.map(({ id, ...a }) => ({ _id: id, ...a, role: 'admin' as const, departmentId: null, zoneId: null, workEmail: `${mailName(a.name)}@citypulse.example`, powers: adminPowers, revokedAt: null })),
  ]
}

/**
 * The website numbers its drawn photos as it goes, so a second call would number them differently.
 * Numbered again from one, in report order, every load matches the first one.
 */
function steadyMedia(reports: Report[]): Report[] {
  const ids = new Map<string, string>()
  for (const r of reports) for (const m of r.media) if (!ids.has(m.id)) ids.set(m.id, `m${ids.size + 1}`)
  const again = (list: MediaAsset[] | undefined) => list?.map((m) => ({ ...m, id: ids.get(m.id) ?? m.id }))
  return reports.map((r) => ({ ...r, media: again(r.media)!, history: r.history.map((e) => (e.media ? { ...e, media: again(e.media) } : e)) }))
}

/** Invented people, problems and decisions, for development and staging only. */
export function demoDocuments(now: number) {
  const community = seedCommunity(now)
  const reports = steadyMedia(community.reports)
  const signals = seedSignals(now)
  const platform = seedPlatform(now)
  const officers = seedOfficers()
  const travel = seedTravel(now)

  const reportDocs: ReportDoc[] = reports.map((r) => ({
    ...stored(r),
    location: toPoint(r.position),
    districtId: districtAt(r.position, districts)?.id ?? null,
    visibility: visibilityOf(r),
    // No `risk`: the AI part reads that itself. Its word rules cannot be loaded by plain Node yet.
    version: 1,
  }))

  // Just after the thing it is about, so a history never shows someone confirming what was not yet there.
  const madeAt = new Map([...reports, ...community.comments].map((x) => [x.id, x.createdAt]))
  const lists = { confirmed: 'confirm', saved: 'save', followed: 'follow', helpful: 'helpful' } as const
  const engagements = Object.entries(community.engagement).flatMap(([citizenId, mine]) =>
    (Object.keys(lists) as (keyof typeof lists)[]).flatMap((list) => mine[list].map((targetId) => ({
      _id: `${citizenId}:${lists[list]}:${targetId}`, citizenId, action: lists[list], targetId, at: Math.min(now, madeAt.get(targetId)! + 60_000),
    }))),
  )

  // The website sets journeys by the clock of the machine it runs on. Here that must be Karachi's.
  const onKarachiClock = (at: number) => at - new Date(at).getTimezoneOffset() * 60_000 - KARACHI_OFFSET

  return {
    citizens: community.citizens.map((c) => stored(c)),
    staff: staffDocuments(),
    roster: roster.map((line) => ({ _id: `${line.departmentId}:${line.staffNo}`, ...line })),
    staffRequests: platform.requests.map((r) => ({ ...stored(r), state: 'open' as const })),
    reports: reportDocs,
    comments: community.comments.map((c) => stored(c)),
    engagements,
    notifications: community.notifications.map((n) => stored(n)),
    officers: officers.map((o) => ({ ...stored(o), location: toPoint(o.at) })),
    workOrders: Object.values(seedOperations(reports, officers, now).orders).map((o) => stored(o)),
    flags: platform.flags.map((f) => ({ ...stored(f), state: 'open' as const })),
    appeals: platform.appeals.map((a) => ({ ...stored(a), state: 'open' as const, refusalId: refusalOf(reports.find((r) => r.id === a.reportId)!)!.id })),
    signals: signals.map((s) => ({ ...stored(s), source: 'demo' })),
    // One row for each day in Karachi.
    pulseDays: seedPulseHistory(now).map((day) => ({ _id: new Date(day.at + KARACHI_OFFSET).toISOString().slice(0, 10), ...day })),
    commutes: travel.commutes.map((c) => ({ ...stored(c), lastAlertAt: null, nextDueAt: null })),
    journeys: travel.journeys.map((j) => {
      const startedAt = onKarachiClock(j.startedAt)
      return { ...stored(j), startedAt, expiresAt: new Date(startedAt + defaultSettings.journeyDays * DAY) }
    }),
    modelRuns: seedModelRuns(now).map((run) => ({ ...stored(run), task: 'triage', model: 'demo', promptVersion: 'demo', source: 'rules' as const, tokens: { in: 0, out: 0 }, cost: 0, tookMs: 0 })),
    // The last number used, as for the audit log: adding one gives the next report its number.
    counters: [{ _id: 'reports', next: Math.max(...reports.map((r) => Number(r.id.split('-')[1]))) }],
  } satisfies Documents
}

/** The demo's past decisions, oldest first. They are written through `record`, which seals them. */
export const demoAudit = (now: number) => seedPlatform(now).audit
