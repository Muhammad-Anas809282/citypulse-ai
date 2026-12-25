import type { AuditEntry } from '@/domain/audit'
import type { ModelRun } from '@/domain/intelligence'
import type { AdminAction } from '@/domain/messages'
import type { CitizenPage, PlatformHealth, PlatformSettings, RosterLine } from '@/domain/platform'
import type { CategoryId, DepartmentId, Report, Severity } from '@/domain/types'
import type { PlatformSnapshot } from '../platform'
import type { CityDataSource } from '../source'
import { desk, type DeskSnapshot } from './desk'
import { http, ServerRefusal } from './http'

/** B7. What administrators do, answered by the server. */

/* ---------- What was loaded last ---------- */

/** Rules, settings and boundaries are saved on top of the version these screens show. An older one is refused. */
interface Seen {
  version: number
  zonesVersion: number
  settings: PlatformSettings
}
let seen: Seen | null = null
const shown = (): Seen => {
  if (!seen) throw new ServerRefusal(409, 'conflict', 'Open this page again before you change it.')
  return seen
}

const refusedAs = (error: unknown, ...statuses: number[]) => error instanceof ServerRefusal && statuses.includes(error.status)

async function loadPlatform(): Promise<PlatformSnapshot> {
  try {
    const { version, zonesVersion, ...platform } = await http.get<PlatformSnapshot & Omit<Seen, 'settings'>>('/admin/platform')
    seen = { version, zonesVersion, settings: platform.settings }
    return platform
  } catch (error) {
    // Everyone else needs the rules and settings too, and has no office.
    if (!refusedAs(error, 401, 403)) throw error
    seen = null
    const open = await http.get<Pick<PlatformSnapshot, 'rules' | 'settings' | 'zones'>>('/platform/public')
    return { flags: [], appeals: [], requests: [], staff: [], revoked: [], departments: [], owners: {}, audit: [], ...open }
  }
}

/* ---------- Decisions ---------- */

/** The code of a change that is not in force yet, because another administrator has to agree first. */
export const WAITS = 'waits_for_agreement'

/** What the server also needs, and `AdminAction` does not name. `src/store/admin.ts` has to send it along. */
export type Sent = AdminAction & {
  note?: string
  /** For a report that passes: what the moderator chose. */
  labels?: { category: CategoryId; severity: Severity; departmentId: DepartmentId }
  /** For zones: where the officers of a closed office go. */
  moves?: Record<string, string>
}

const DAY = 86_400_000
const at = (path: string, id: string, rest = '') => `/admin/${path}/${encodeURIComponent(id)}${rest}`
type Answer = { done?: boolean; message?: string; version?: number; settings?: PlatformSettings }

function send(action: Sent): Promise<Answer> {
  const { note } = action
  switch (action.type) {
    case 'report': {
      const { outcome, labels } = action
      if (outcome === 'kept') return http.post(at('reports', action.reportId, '/decision'), { outcome })
      if (outcome === 'refused') return http.post(at('reports', action.reportId, '/decision'), { outcome, note })
      // Without them the corrections would be lost, and the report would go to the wrong department.
      if (!labels) throw new ServerRefusal(400, 'invalid', 'The corrections were not sent along. Nothing was changed.')
      return http.post(at('reports', action.reportId, '/decision'), { outcome, note: note || undefined, category: labels.category, severity: labels.severity, departmentId: labels.departmentId })
    }
    case 'comment': return http.post(at('comments', action.commentId, '/decision'), { kept: action.kept, note: note || undefined })
    case 'appeal': {
      const { id, decision } = action.appeal
      return http.post(at('appeals', id, '/decision'), { reopened: decision?.reopened ?? false, note: decision?.note ?? note ?? '', departmentId: decision?.reopened ? action.labels?.departmentId : undefined })
    }
    case 'staff': return http.post(at('staff-requests', action.request.id, '/decision'), { approved: Boolean(action.official), zoneId: action.official?.zoneId, note: note || undefined })
    case 'access': return http.post(at('staff', action.officialId, '/access'), { allowed: action.allowed, note: note || undefined })
    // The server counts the days from its own clock.
    case 'suspension': return http.post(at('citizens', action.citizenId, '/suspension'), { days: action.until === null ? null : Math.max(1, Math.round((action.until - Date.now()) / DAY)), reason: action.reason })
    case 'restore': return http.delete(at('citizens', action.citizenId, '/suspension'))
    case 'warning': return http.post(at('citizens', action.citizenId, '/message'), { body: action.body })
    case 'department': {
      const { id, name, shortName, remit } = action.department
      const body = { name, shortName, remit, takes: action.owns }
      // Only the server knows whether the department is new.
      return http.put<Answer>(at('departments', id), body).catch((error) => {
        if (refusedAs(error, 404)) return http.post<Answer>('/admin/departments', body)
        throw error
      })
    }
    case 'officer': {
      const { name, post, departmentId, zoneId, skills } = action.officer
      return http.post('/admin/officers', { name, post, departmentId, zoneId, skills })
    }
    case 'rules': return http.put('/admin/rules', { rules: action.rules, note: note || undefined, version: shown().version })
    case 'zones': return http.put('/admin/zones', { zones: action.zones, moves: action.moves, version: shown().zonesVersion })
    case 'settings': {
      const { version, settings } = shown()
      // Only what this person changed, so nothing else is put back to what it was when the page opened.
      const changed = (Object.keys(action.settings) as (keyof PlatformSettings)[]).filter((k) => JSON.stringify(action.settings[k]) !== JSON.stringify(settings[k]))
      return http.patch('/admin/settings', { ...Object.fromEntries(changed.map((k) => [k, action.settings[k]])), version })
    }
  }
}

/** Refuses with the code `WAITS` when the change became a proposal, so no screen can take it for done. */
async function decide(action: AdminAction): Promise<void> {
  const answer = await send(action)
  if (answer?.done === false) throw new ServerRefusal(202, WAITS, answer.message ?? 'Another administrator has to agree before this takes effect.')
  // The next change is made on top of this one, also before the news of it comes back.
  if (seen && action.type === 'settings') seen = { ...seen, version: answer.version ?? seen.version, settings: answer.settings ?? seen.settings }
  if (seen && action.type === 'zones') seen = { ...seen, zonesVersion: answer.version ?? seen.zonesVersion }
}

/* ---------- More than the screens ask for today ---------- */

export interface Proposal extends Omit<AuditEntry, 'actor' | 'seal'> {
  kind: 'rules' | 'pause' | 'access' | 'powers' | 'administrator'
  by: string
  /** Proposed by whoever is asking. They may take it back, but not agree to it. */
  mine: boolean
  /** It is about whoever is asking, and somebody else could answer it. */
  aboutMe: boolean
}
export const adminOffice = {
  /** The name behind a hidden profile. It is in the audit log before it arrives here. */
  revealName: async (citizenId: string) => (await http.post<{ name: string }>(at('citizens', citizenId, '/reveal'))).name,
  /** Asks the server, which holds the key of the seals. A browser cannot check them. */
  checkAudit: () => http.get<{ whole: boolean; brokenAt: number | null; entry: AuditEntry | null; count: number }>('/admin/audit/check'),
  listProposals: async () => (await http.get<{ proposals: Proposal[] }>('/admin/proposals')).proposals,
  agree: (proposalId: string) => http.post(at('proposals', proposalId, '/agree')),
  withdraw: (proposalId: string) => http.post(at('proposals', proposalId, '/withdraw')),
}

/** A query string of whatever is set. */
const query = (parts: Record<string, string | number | null | undefined>) => {
  const set = Object.entries(parts).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => [k, String(v)])
  return new URLSearchParams(set).toString()
}

export const admin = {
  pageAudit: ({ area, actor, days, words }, cursor, limit = 50) => http.get<{ entries: AuditEntry[]; next: number | null }>(`/admin/audit?${query({ area, actor, days, words: words.trim().slice(0, 100), cursor, limit })}`),
  pageCitizens: ({ words, area, show }, cursor, limit = 50) => http.get<CitizenPage>(`/admin/citizens?${query({ q: words.trim().slice(0, 80), area, show, cursor, limit })}`),
  loadCitizenReports: async (citizenId) => (await http.get<{ reports: Report[] }>(at('citizens', citizenId, '/reports'))).reports,
  loadHealth: () => http.get<PlatformHealth>('/admin/health'),
  loadPlatform,
  loadModelRuns: async () => (await http.get<{ runs: ModelRun[] }>('/admin/model-runs')).runs,
  listRoster: async () => (await http.get<{ roster: RosterLine[] }>('/admin/roster')).roster,
  // An administrator has no desk. The office works with every department's crews instead.
  loadOperations: (reports) => desk.loadOperations(reports).catch((error) => {
    if (refusedAs(error, 403)) return http.get<DeskSnapshot>('/admin/operations')
    throw error
  }),
  decide,
  notePrivateView: (citizenId) => adminOffice.revealName(citizenId),
} satisfies Partial<CityDataSource>
