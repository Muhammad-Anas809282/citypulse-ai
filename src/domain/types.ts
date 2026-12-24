/** Shared domain vocabulary. Matches the shapes a future REST API will return. */
import type { LatLng } from './geo'

export type Role = 'citizen' | 'official' | 'admin'

export type Severity = 'low' | 'moderate' | 'high' | 'critical'

export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'confirmed'
  | 'rejected'

export type CategoryId =
  | 'flooding'
  | 'water'
  | 'road'
  | 'signal'
  | 'waste'
  | 'electricity'
  | 'streetlight'
  | 'safety'

/** The six departments the city starts with. Administrators can add more, so any id is allowed. */
export type FirstDepartmentId = 'kwsc' | 'kmc' | 'sswmb' | 'ke' | 'traffic' | 'commissioner'
export type DepartmentId = FirstDepartmentId | (string & {})

export interface Department {
  id: DepartmentId
  name: string
  shortName: string
  remit: string
}

export interface Category {
  id: CategoryId
  label: string
  example: string
  departmentId: DepartmentId
}

export interface Persona {
  id: string
  name: string
  role: Role
  title: string
  area: string
}

/* ---------- Community (phase 2) ---------- */

export interface AlertPreferences {
  replies: boolean
  statusChanges: boolean
  areaAlerts: boolean
}

export interface Citizen {
  id: string
  name: string
  bio: string
  homeArea: string | null
  followedAreas: string[]
  interests: CategoryId[]
  /** When true, other people see "A resident of <area>" and cannot open the profile. */
  hideName: boolean
  alerts: AlertPreferences
  onboarded: boolean
  joinedAt: number
  /** Set by an administrator. They can still read, but not take part. */
  suspension?: Suspension
}

export interface Suspension {
  /** Null until someone lifts it. */
  until: number | null
  reason: string
  at: number
}

export type SceneId = 'flood' | 'manhole' | 'signal' | 'waste' | 'sparks' | 'streetlight' | 'leak' | 'billboard' | 'cavein'
export type SceneLight = 'day' | 'dusk' | 'night' | 'rain'

interface MediaBase {
  id: string
  kind: 'image' | 'video'
  alt: string
  /** Seconds. Videos only. */
  duration?: number
}

/** Demo media, drawn in code. */
export interface DrawnMedia extends MediaBase {
  source?: undefined
  scene: SceneId
  light: SceneLight
  /** Varies the skyline, so two reports never share a street. */
  seed: number
  /** Crops the same scene closer, like a second photo from the same spot. */
  framing?: 'wide' | 'close' | 'left'
  /** Shows the place after the problem was fixed. */
  fixed?: boolean
}

/** A photo or video a person added. The file itself lives in media storage under `fileKey`. */
export interface UploadedMedia extends MediaBase {
  source: 'upload'
  fileKey: string
  /** Measured on the device when the photo was added. Absent for videos. */
  quality?: PhotoQuality
}

export type MediaAsset = DrawnMedia | UploadedMedia

export interface PhotoQuality {
  dark: boolean
  blurry: boolean
}

export interface Report {
  id: string
  title: string
  body: string
  area: string
  place: string
  position: LatLng
  category: CategoryId
  severity: Severity
  status: ReportStatus
  departmentId: DepartmentId
  authorId: string
  createdAt: number
  media: MediaAsset[]
  confirmCount: number
  followerCount: number
  /** Every status the report has been through, oldest first. */
  history: StatusEvent[]
  /** What the model suggested and what the person changed. Absent on reports made before AI checks. */
  triage?: TriageRecord
}

/** Who moved a report. Anyone else is a department id. */
export type StatusActor = 'citizen' | 'ai' | 'moderator' | DepartmentId

export interface StatusEvent {
  id: string
  status: ReportStatus
  at: number
  by: StatusActor
  note?: string
  /** Evidence of the work, such as a photo after the fix. */
  media?: MediaAsset[]
  /** Set when one department hands the report to another. */
  passedTo?: DepartmentId
}

/* ---------- AI triage (phase 3) ---------- */

export type TriageField = 'category' | 'severity' | 'department'
export type ModerationVerdict = 'clear' | 'review' | 'blocked'

/** Kept with the report, so moderators and model owners can see how often people correct the AI. */
export interface TriageRecord {
  category: CategoryId | null
  confidence: number
  severity: Severity
  departmentId: DepartmentId
  verdict: ModerationVerdict
  corrected: TriageField[]
}

export interface Comment {
  id: string
  reportId: string
  /** A citizen id, or a department id when `official` is true. */
  authorId: string
  official?: boolean
  parentId?: string
  body: string
  createdAt: number
  helpfulCount: number
  deleted?: boolean
  /** Hidden by a moderator, not by its author. */
  removed?: boolean
}

/** What one account has done. Lists hold report ids, except `helpful`, which holds comment ids. */
export interface Engagement {
  confirmed: string[]
  saved: string[]
  followed: string[]
  helpful: string[]
}

/** `account` is about the person's own account, so it cannot be switched off. */
export type NotificationKind = 'status' | 'reply' | 'official' | 'milestone' | 'area_alert' | 'commute' | 'account'

export interface AppNotification {
  id: string
  recipientId: string
  kind: NotificationKind
  title: string
  body: string
  reportId?: string
  commuteId?: string
  area?: string
  createdAt: number
  read: boolean
}

export interface CommunitySnapshot {
  citizens: Citizen[]
  reports: Report[]
  comments: Comment[]
  engagement: Record<string, Engagement>
  notifications: AppNotification[]
}

/* ---------- Moderation (phase 7) ---------- */

export type FlagReason = 'unclear' | 'unsure' | 'insult' | 'selling' | 'private' | 'false' | 'other'

/** A request to look at a report or a comment. */
export interface Flag {
  id: string
  kind: 'report' | 'comment'
  targetId: string
  /** 'ai', or the citizen who asked. */
  by: string
  reason: FlagReason
  /** What the citizen wrote. */
  note?: string
  /** The words that made the AI stop. */
  words?: string[]
  confidence?: number
  at: number
  /** Set once a moderator has looked. */
  decision?: { kept: boolean; by: string; at: number; note?: string }
}

/** Pushed by the server. The mock emits the first six on a timer. */
export type CommunityEvent =
  | { type: 'comment'; comment: Comment }
  | { type: 'notification'; notification: AppNotification }
  | { type: 'status'; reportId: string; event: StatusEvent }
  | { type: 'confirmed'; reportId: string; citizenId: string }
  /** A message from a crew to its own department. Never public. */
  | { type: 'field'; reportId: string; officerId: string; body: string; at: number }
  /** The AI, or a neighbour, asks a moderator to look at something. */
  | { type: 'flag'; flag: Flag }
  /** A new report that everyone may see, or a held one for its author, with whoever wrote it. */
  | { type: 'report'; report: Report; people: Citizen[] }
  /** The totals after someone confirmed or followed. Never says who. */
  | { type: 'counts'; reportId: string; confirmCount: number; followerCount: number }
  /** Something everyone works with has changed. Load it again. */
  | { type: 'changed'; what: 'platform' | 'city' | 'directory' }
  /** This person may no longer be here. */
  | { type: 'access-ended' }
