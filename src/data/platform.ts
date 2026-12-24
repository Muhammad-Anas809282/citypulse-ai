import { sealAll, type AuditEntry } from '@/domain/audit'
import type { Zone } from '@/domain/city'
import type { Officer, Official } from '@/domain/operations'
import { defaultRules, defaultSettings, type Admin, type Appeal, type PlatformRules, type PlatformSettings, type RosterLine, type StaffRequest } from '@/domain/platform'
import type { CategoryId, Department, DepartmentId, Flag } from '@/domain/types'
import { officials } from './staff'

/** The demo administration. Every person, request and decision here is invented. */

const MIN = 60_000
const HR = 60 * MIN
const DAY = 24 * HR

export const DEMO_ADMIN_ID = 'demo-admin'

export const admins: Admin[] = [
  { id: DEMO_ADMIN_ID, staffNo: 'CP-0001', name: 'Sana Baloch', title: 'Platform administrator' },
  { id: 'admin-omar', staffNo: 'CP-0002', name: 'Omar Farid', title: 'Moderation lead' },
]

export interface PlatformSnapshot {
  flags: Flag[]
  appeals: Appeal[]
  requests: StaffRequest[]
  /** Officials let in since the platform opened. */
  staff: Official[]
  /** Officials who may no longer sign in. */
  revoked: string[]
  /** Departments that were added or changed. */
  departments: Department[]
  /** Problems that were moved to another department. */
  owners: Partial<Record<CategoryId, DepartmentId>>
  /** Null while nobody has changed the boundaries. */
  zones: Zone[] | null
  rules: PlatformRules
  settings: PlatformSettings
  audit: AuditEntry[]
}

/** The staff lists that departments send in. Somebody not on it can still ask, and be refused. */
export const roster: RosterLine[] = [
  ...officials.map(({ staffNo, name, departmentId }) => ({ staffNo, name, departmentId })),
  { staffNo: 'KWSC-1107', name: 'Mehwish Tanveer', departmentId: 'kwsc' },
  { staffNo: 'KWSC-1163', name: 'Danyal Rehmani', departmentId: 'kwsc' },
  { staffNo: 'KMC-2304', name: 'Faheem Siddiq', departmentId: 'kmc' },
  { staffNo: 'KMC-2377', name: 'Sidra Naeem', departmentId: 'kmc' },
  { staffNo: 'SSWMB-0911', name: 'Ghazala Parwar', departmentId: 'sswmb' },
  { staffNo: 'KE-5608', name: 'Sheraz Alvi', departmentId: 'ke' },
  { staffNo: 'TP-1342', name: 'Nadeem Kakar', departmentId: 'traffic' },
  { staffNo: 'CK-0318', name: 'Uzma Jamali', departmentId: 'commissioner' },
]

/** A person on the list who has not asked yet, so a visitor can try the whole way in. */
export const demoApplicant = { name: 'Danyal Rehmani', staffNo: 'KWSC-1163', email: 'danyal.r@kwsc.example', title: 'Water supply, night desk', departmentId: 'kwsc' as DepartmentId }

type Ago<T extends { at: number }> = Omit<T, 'at'> & { ago: number }
const dated = <T extends { at: number }>(now: number, list: Ago<T>[]) => list.map(({ ago, ...rest }) => ({ ...rest, at: now - ago }) as unknown as T)

const flagSeeds: Ago<Flag>[] = [
  { id: 'flag-1', kind: 'comment', targetId: 'c27', by: 'ai', reason: 'selling', words: ['on rent', 'best price', 'message me'], confidence: 0.94, ago: 85 * MIN },
  { id: 'flag-2', kind: 'comment', targetId: 'c28', by: 'ai', reason: 'insult', words: ['idiots'], confidence: 0.86, ago: 17 * HR },
  { id: 'flag-3', kind: 'comment', targetId: 'c9', by: 'saad', reason: 'false', note: 'Medical advice from a stranger. Is this right?', ago: 25 * MIN },
  { id: 'flag-4', kind: 'report', targetId: 'KHI-2012', by: 'zainab', reason: 'other', note: 'The place looks wrong. Babar Market has two transformers.', ago: 9 * HR },
]

const appealSeeds: Ago<Appeal>[] = [
  { id: 'appeal-1', reportId: 'KHI-1998', citizenId: 'zainab', body: 'The kiosk is not inside the shop. It stands on the public footpath, two metres from the kerb. Wheelchairs cannot pass at all.', ago: 28 * HR },
  { id: 'appeal-2', reportId: 'KHI-1997', citizenId: 'kamran', body: 'It is behind Masjid-e-Quba in Street 9, beside the blue gate. The gutter lid is cracked down the middle.', ago: 11 * HR },
]

const requestSeeds: Ago<StaffRequest>[] = [
  { id: 'request-1', name: 'Mehwish Tanveer', staffNo: 'KWSC-1107', email: 'mehwish.t@kwsc.example', title: 'Water supply, day desk', departmentId: 'kwsc', ago: 5 * HR },
  { id: 'request-2', name: 'Faheem Siddiq', staffNo: 'KMC-2304', email: 'faheem.siddiq@mail.example', title: 'Streetlight control', departmentId: 'kmc', ago: 21 * HR },
  { id: 'request-3', name: 'Rabia Shah', staffNo: 'TP-1290', email: 'rabia@trafficpolice.example', title: 'Signals control room', departmentId: 'traffic', ago: 27 * HR },
  { id: 'request-4', name: 'Kashan Raza', staffNo: 'KE-7781', email: 'kashan.raza@kelectric.example', title: 'Network operations', departmentId: 'ke', ago: 2 * DAY },
]

const [sana, omar] = ['Sana Baloch', 'Omar Farid']
const auditSeeds: Ago<AuditEntry>[] = [
  { id: 'audit-1', ago: 20 * DAY, actor: sana, area: 'departments', action: 'Opened the platform to a department', target: { kind: 'department', id: 'commissioner', label: 'Commissioner' }, note: 'Last of the first six.' },
  { id: 'audit-2', ago: 19 * DAY, actor: sana, area: 'people', action: 'Gave staff access', target: { kind: 'staff', id: 'official-commissioner', label: 'Yasir Baig' }, note: 'Checked by phone with the office.' },
  { id: 'audit-3', ago: 16 * DAY, actor: sana, area: 'platform', action: 'Changed the priority rules', target: { kind: 'rules', id: 'rules', label: 'Priority rules' }, changes: [{ label: 'Time used', before: '14', after: '18' }, { label: 'People affected', before: '20', after: '16' }], note: 'Quiet areas waited too long.' },
  { id: 'audit-4', ago: 12 * DAY, actor: omar, area: 'moderation', action: 'Removed a comment', target: { kind: 'report', id: 'KHI-1988', label: 'Broken footpath outside the Block 13 park' }, note: 'It named a shopkeeper.' },
  { id: 'audit-5', ago: 9 * DAY, actor: omar, area: 'moderation', action: 'Kept a comment', target: { kind: 'report', id: 'KHI-1988', label: 'Broken footpath outside the Block 13 park' }, note: 'Angry, but not an insult.' },
  { id: 'audit-6', ago: 6 * DAY, actor: sana, area: 'platform', action: 'Changed a setting', target: { kind: 'settings', id: 'settings', label: 'Settings' }, changes: [{ label: 'Staff session', before: '24 hours', after: '12 hours' }] },
  { id: 'audit-7', ago: 3 * DAY, actor: omar, area: 'people', action: 'Refused staff access', target: { kind: 'staff', id: 'KWSC-3321', label: 'KWSC-3321' }, note: 'Nobody with this number works there.' },
  { id: 'audit-8', ago: 26 * HR, actor: omar, area: 'moderation', action: 'Let a report through', target: { kind: 'report', id: 'KHI-2027', label: 'Korangi Causeway is going under again' } },
]

export const seedPlatform = (now: number): PlatformSnapshot => ({
  flags: dated<Flag>(now, flagSeeds),
  appeals: dated<Appeal>(now, appealSeeds),
  requests: dated<StaffRequest>(now, requestSeeds),
  staff: [], revoked: [], departments: [], owners: {}, zones: null, rules: defaultRules, settings: defaultSettings,
  audit: sealAll(dated<AuditEntry>(now, auditSeeds)),
})

/** What an administrator can ask the server to do. One door, so every change is written to the log. */
export type AdminAction =
  | { type: 'report'; reportId: string; authorId: string; title: string; outcome: 'passed' | 'refused' | 'kept'; note?: string }
  | { type: 'comment'; commentId: string; authorId: string; reportId: string; title: string; kept: boolean; note?: string }
  | { type: 'appeal'; appeal: Appeal; title: string }
  | { type: 'staff'; request: StaffRequest; official?: Official }
  | { type: 'access'; officialId: string; allowed: boolean }
  | { type: 'suspension'; citizenId: string; until: number | null; reason: string }
  | { type: 'restore'; citizenId: string }
  | { type: 'warning'; citizenId: string; body: string }
  | { type: 'department'; department: Department; owns: CategoryId[] }
  | { type: 'officer'; officer: Officer }
  | { type: 'rules'; rules: PlatformRules }
  | { type: 'zones'; zones: Zone[] }
  | { type: 'settings'; settings: PlatformSettings }

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

/** What the server tells the person an administrator's decision is about. */
export function messageFor(action: AdminAction): { recipientId: string; title: string; body: string; reportId?: string } | null {
  switch (action.type) {
    case 'report': return action.outcome === 'kept' ? null : {
      recipientId: action.authorId, reportId: action.reportId,
      title: action.outcome === 'passed' ? 'A moderator passed your report on' : 'A moderator did not accept your report', body: `${action.title}. ${action.note ?? ''}`.trim(),
    }
    case 'comment': return action.kept ? null : { recipientId: action.authorId, reportId: action.reportId, title: 'A moderator removed your comment', body: `On “${action.title}”. ${action.note ?? ''}`.trim() }
    case 'appeal': return { recipientId: action.appeal.citizenId, reportId: action.appeal.reportId, title: action.appeal.decision?.reopened ? 'Your report is open again' : 'We looked again, and the decision stands', body: `${action.title}. ${action.appeal.decision?.note ?? ''}`.trim() }
    case 'suspension': return { recipientId: action.citizenId, title: action.until ? `Your account is paused until ${day(action.until)}` : 'Your account is paused', body: `${action.reason} You can still read everything.` }
    case 'restore': return { recipientId: action.citizenId, title: 'Your account is active again', body: 'Welcome back. You can report, comment and confirm as before.' }
    case 'warning': return { recipientId: action.citizenId, title: 'A message from the moderators', body: action.body }
    default: return null
  }
}
