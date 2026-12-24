import type { AuditEntry } from '@/domain/audit'
import type { CitySignal, DistrictId, RoadSignal, Zone } from '@/domain/city'
import type { Commute, Journey } from '@/domain/commute'
import type { ModelRun } from '@/domain/intelligence'
import type { Officer, Official, WorkOrder } from '@/domain/operations'
import type { Appeal, PlatformRules, PlatformSettings, RosterLine, StaffRequest } from '@/domain/platform'
import type { RiskReading } from '@/domain/priority'
import type { PulseDay } from '@/domain/pulse'
import type { AppNotification, Category, CategoryId, Citizen, Comment, Department, DepartmentId, Flag, Report } from '@/domain/types'
import type { Capability } from '@/domain/access'
import type { Area, Point } from './geo'

/**
 * What is stored. Documents keep the shapes of `src/domain`, with `_id` in place of `id` and times as
 * milliseconds, so the rules read them as they are. Extra fields are the server's own and never leave it
 * unless `views.ts` says so. `expiresAt` is a real Date, because MongoDB only forgets by dates.
 */
export type Stored<T extends { id: string }> = Omit<T, 'id'> & { _id: string }

/** `held`: waits for a moderator. `refused`: a moderator turned it down. Both are seen by the author and staff only. */
export type Visibility = 'public' | 'held' | 'refused'

export type ReportDoc = Stored<Report> & {
  location: Point
  districtId: DistrictId | null
  visibility: Visibility
  /** Goes up by one with every change, so two people can never both act on the same state. */
  version: number
  /** What the AI made of the danger. Absent until it has read the report. */
  risk?: RiskReading & { at: number; source: 'gemini' | 'rules' }
}
export type CitizenDoc = Stored<Citizen>
/** How a citizen is reached. Kept away from the profile, so no list can leak it. */
export interface IdentityDoc { _id: string; citizenId: string; kind: 'email' | 'phone'; valueHash: string; value: string; at: number }
export type StaffDoc = Stored<Omit<Official, 'departmentId' | 'zoneId'>> & {
  role: 'official' | 'admin'
  departmentId: DepartmentId | null
  zoneId: string | null
  workEmail: string
  /** Administrators only. What this one may do, out of what administrators may do. */
  powers: Capability[]
  revokedAt: number | null
  /** Second factor of administrators, encrypted. */
  totp?: string
}
export interface CodeDoc { _id: string; codeHash: string; left: number; expiresAt: Date }
export interface SessionDoc { _id: string; kind: 'citizen' | 'staff'; subjectId: string; createdAt: number; seenAt: number; expiresAt: Date }
export interface EngagementDoc { _id: string; citizenId: string; action: 'confirm' | 'save' | 'follow' | 'helpful'; targetId: string; at: number }
export type NotificationDoc = Stored<AppNotification>
export interface MediaDoc {
  _id: string
  ownerId: string
  ownerKind: 'citizen' | 'staff'
  kind: 'image'
  state: 'pending' | 'ready' | 'refused'
  bytes: number
  width?: number
  height?: number
  /** The report or proof it belongs to. */
  reportId: string | null
  at: number
  /** Forgotten a day after an upload that nobody used. Absent once it belongs to a report. */
  expiresAt?: Date
}
export type SignalDoc = Stored<CitySignal> & { source: string }
export type NoticeDoc = Stored<RoadSignal> & { departmentId: DepartmentId; takenDownAt: number | null }
export interface DistrictDoc { _id: DistrictId; name: string; label: [number, number]; ring: [number, number][]; border: Area }
export type CommuteDoc = Stored<Commute> & { lastAlertAt: number | null; nextDueAt: number | null }
export type JourneyDoc = Stored<Journey> & { expiresAt: Date }
/** `open` waits for a decision. Indexes cannot look for a missing field, so it is said out loud. */
export type FlagDoc = Stored<Flag> & { state: 'open' | 'decided' }
export type AppealDoc = Stored<Appeal> & { state: 'open' | 'decided'; refusalId: string }
export type StaffRequestDoc = Stored<StaffRequest> & { state: 'open' | 'decided' }
export interface PlatformDoc { _id: 'platform'; version: number; rules: PlatformRules; settings: PlatformSettings; changedBy: string; at: number }
export type AuditDoc = Omit<AuditEntry, 'id' | 'seal'> & { _id: string; number: number; actorId: string; previous: string; seal: string }
export type ModelRunDoc = Stored<ModelRun> & { task: string; model: string; promptVersion: string; source: 'gemini' | 'rules'; tokens: { in: number; out: number }; cost: number; tookMs: number }

/** Every collection, by the name it has in the database. */
export interface Schema {
  citizens: CitizenDoc
  identities: IdentityDoc
  staff: StaffDoc
  codes: CodeDoc
  sessions: SessionDoc
  roster: RosterLine & { _id: string }
  staffRequests: StaffRequestDoc
  reports: ReportDoc
  comments: Stored<Comment>
  engagements: EngagementDoc
  notifications: NotificationDoc
  media: MediaDoc
  counters: { _id: string; next: number }
  departments: Stored<Department>
  categories: { _id: CategoryId } & Omit<Category, 'id'>
  areas: { _id: string }
  workOrders: Stored<WorkOrder>
  officers: Stored<Officer> & { location: Point }
  deskReads: { _id: string; staffId: string; departmentId: DepartmentId; seenAt: number }
  districts: DistrictDoc
  zones: Stored<Zone>
  signals: SignalDoc
  roadNotices: NoticeDoc
  pulseDays: { _id: string } & PulseDay
  commutes: CommuteDoc
  journeys: JourneyDoc
  flags: FlagDoc
  appeals: AppealDoc
  platform: PlatformDoc
  platformHistory: Omit<PlatformDoc, '_id'> & { _id: string }
  auditLog: AuditDoc
  modelRuns: ModelRunDoc
  aiSpend: { _id: string; dollars: number; calls: number; expiresAt: Date }
  limits: { _id: string; count: number; expiresAt: Date }
  idempotency: { _id: string; status: number; body: unknown; expiresAt: Date }
  tickets: { _id: string; sessionId: string | null; expiresAt: Date }
  pushSubscriptions: { _id: string; citizenId: string; endpoint: string; keys: { p256dh: string; auth: string }; at: number }
}
export type Name = keyof Schema
