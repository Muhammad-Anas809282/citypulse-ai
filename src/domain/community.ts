import type {
  AlertPreferences, AppNotification, CategoryId, Category, Citizen, Comment, CommunitySnapshot, Engagement, NotificationKind, Report,
  ReportStatus, Severity,
} from './types'

export const emptyEngagement: Engagement = { confirmed: [], saved: [], followed: [], helpful: [] }

const closed: ReportStatus[] = ['resolved', 'confirmed', 'rejected']
export const isOpen = (report: Pick<Report, 'status'>) => !closed.includes(report.status)

/** You cannot vouch for your own report, or for a problem that has already been closed. */
export const canConfirm = (report: Report, viewerId: string | null) => isOpen(report) && report.authorId !== viewerId

/** Only the person who reported it can say whether the repair worked, and only while the department is waiting to hear. */
export const mayAnswer = (report: Pick<Report, 'status' | 'authorId'>, viewerId: string | null) => report.status === 'resolved' && report.authorId === viewerId

/** The AI was not sure this is a city problem, so it waits for a moderator before any department sees it. */
export const isHeld = (report: Pick<Report, 'status' | 'triage'>) => report.status === 'submitted' && report.triage?.verdict === 'review'

/** Held reports, and ones a moderator turned down, are seen only by the person who wrote them. */
export const isPublic = (report: Pick<Report, 'status' | 'triage' | 'history' | 'authorId'>, viewerId: string | null) =>
  report.authorId === viewerId || (!isHeld(report) && !(report.status === 'rejected' && report.history.at(-1)?.by === 'moderator'))

/* ---------- Names and privacy ---------- */

export interface PublicIdentity {
  name: string
  /** Null when the person keeps their profile private. */
  profileId: string | null
}

export function identify(citizen: Citizen | undefined, viewerId: string | null): PublicIdentity {
  if (!citizen) return { name: 'A former member', profileId: null }
  if (citizen.hideName && citizen.id !== viewerId) {
    return { name: `A resident of ${citizen.homeArea ?? 'Karachi'}`, profileId: null }
  }
  return { name: citizen.name, profileId: citizen.id }
}

/* ---------- Feed ---------- */

export type FeedSort = 'for-you' | 'latest' | 'most-confirmed'
export type FeedState = 'all' | 'open' | 'closed'

export interface FeedFilter {
  sort: FeedSort
  state: FeedState
  area: string | null
  category: CategoryId | null
}

const severityWeight: Record<Severity, number> = { low: 0, moderate: 6, high: 14, critical: 24 }
const HOUR = 3_600_000

/** Higher is more relevant. Nearby, serious, widely confirmed and recent reports rise. */
export function relevance(report: Report, viewer: Citizen | null, now: number): number {
  const nearby = report.area === viewer?.homeArea ? 30 : viewer?.followedAreas.includes(report.area) ? 22 : 0
  const interest = viewer?.interests.includes(report.category) ? 8 : 0
  const crowd = Math.log2(1 + report.confirmCount) * 3
  const age = Math.max(0, now - report.createdAt) / HOUR
  return nearby + interest + severityWeight[report.severity] + crowd + (isOpen(report) ? 10 : 0) - Math.sqrt(age) * 4
}

export function buildFeed(reports: Report[], filter: FeedFilter, viewer: Citizen | null, now: number): Report[] {
  const matching = reports.filter(
    (r) =>
      (!filter.area || r.area === filter.area) &&
      (!filter.category || r.category === filter.category) &&
      (filter.state === 'all' || (filter.state === 'open') === isOpen(r)),
  )
  const by: Record<FeedSort, (a: Report, b: Report) => number> = {
    'for-you': (a, b) => relevance(b, viewer, now) - relevance(a, viewer, now),
    latest: (a, b) => b.createdAt - a.createdAt,
    'most-confirmed': (a, b) => b.confirmCount - a.confirmCount,
  }
  return matching.sort(by[filter.sort])
}

/** Past this many confirmations, one more person changes little. */
export const WELL_CONFIRMED = 50

/** Open reports near the viewer that few people have vouched for yet. */
export function needsConfirmation(reports: Report[], viewer: Citizen, engagement: Engagement, limit = 3): Report[] {
  const areas = new Set([viewer.homeArea, ...viewer.followedAreas])
  return reports
    .filter((r) => canConfirm(r, viewer.id) && areas.has(r.area) && r.confirmCount < WELL_CONFIRMED && !engagement.confirmed.includes(r.id))
    .sort((a, b) => a.confirmCount - b.confirmCount)
    .slice(0, limit)
}

export const similarReports = (report: Report, all: Report[], limit = 3) =>
  all
    .filter((r) => r.id !== report.id && (r.area === report.area || r.category === report.category))
    .sort((a, b) => Number(b.area === report.area) - Number(a.area === report.area) || b.createdAt - a.createdAt)
    .slice(0, limit)

/* ---------- Comments ---------- */

export const COMMENT_LIMIT = 400
const PHONE = /(?:\+?92|0)[\s-]?3\d{2}[\s-]?\d{7}/
const CNIC = /\b\d{5}-?\d{7}-?\d\b/

/** Names a private detail that should never be published, or null. */
export const privateDetailIn = (text: string) => (PHONE.test(text) ? 'phone number' : CNIC.test(text) ? 'CNIC number' : null)

/** Returns a reason the comment cannot be posted, or null. */
export function commentProblem(body: string): string | null {
  const text = body.trim()
  if (!text) return 'Write something first.'
  if (text.length > COMMENT_LIMIT) return `Shorten this to ${COMMENT_LIMIT} characters.`
  const detail = privateDetailIn(text)
  return detail && `Remove the ${detail}. Comments are public.`
}

export interface CommentNode extends Comment {
  replies: Comment[]
}

/** Official updates first, then oldest to newest. A deleted comment survives only if it has replies. */
export function threadComments(comments: Comment[], reportId: string): CommentNode[] {
  const own = comments.filter((c) => c.reportId === reportId).sort((a, b) => a.createdAt - b.createdAt)
  return own
    .filter((c) => !c.parentId)
    .map((c) => ({ ...c, replies: own.filter((r) => r.parentId === c.id && !r.deleted && !r.removed) }))
    .filter((c) => (!c.deleted && !c.removed) || c.replies.length > 0)
    .sort((a, b) => Number(Boolean(b.official)) - Number(Boolean(a.official)))
}

export const commentCount = (comments: Comment[], reportId: string) =>
  comments.reduce((n, c) => n + Number(c.reportId === reportId && !c.deleted && !c.removed), 0)

export const latestOfficial = (comments: Comment[], reportId: string) =>
  comments.filter((c) => c.reportId === reportId && c.official).sort((a, b) => b.createdAt - a.createdAt)[0]

/* ---------- Profiles ---------- */

export function citizenActivity(id: string, data: Pick<CommunitySnapshot, 'reports' | 'comments' | 'engagement'>) {
  const reports = data.reports.filter((r) => r.authorId === id).sort((a, b) => b.createdAt - a.createdAt)
  const confirmedIds = data.engagement[id]?.confirmed ?? []
  return {
    reports,
    confirmed: data.reports.filter((r) => confirmedIds.includes(r.id)).sort((a, b) => b.createdAt - a.createdAt),
    comments: data.comments.filter((c) => c.authorId === id && !c.official && !c.deleted && !c.removed).sort((a, b) => b.createdAt - a.createdAt),
    fixed: reports.filter((r) => r.status === 'resolved' || r.status === 'confirmed').length,
  }
}

export const NAME_LIMIT = 40
export const BIO_LIMIT = 160
export function nameProblem(name: string): string | null {
  const text = name.trim()
  if (text.length < 2) return 'Enter your name.'
  if (text.length > NAME_LIMIT) return `Use ${NAME_LIMIT} characters or fewer.`
  if (/\d/.test(text)) return 'A name cannot contain numbers.'
  return null
}

/** Someone who has just joined. They hear about everything until they choose. */
export const newCitizen = (name: string, now: number): Omit<Citizen, 'id'> => ({
  name, bio: '', homeArea: null, followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: false, joinedAt: now,
})

/* ---------- Notifications ---------- */

export type NotificationFilter = 'all' | 'unread' | 'reports' | 'area' | 'commute'

/** Commute alerts are switched on and off for each commute instead. */
const preferenceFor: Record<Exclude<NotificationKind, 'commute' | 'account'>, keyof AlertPreferences> = {
  reply: 'replies',
  official: 'statusChanges',
  status: 'statusChanges',
  milestone: 'statusChanges',
  area_alert: 'areaAlerts',
}
export const wantsNotification = (prefs: AlertPreferences, kind: NotificationKind) => kind === 'commute' || kind === 'account' || prefs[preferenceFor[kind]]

export function inboxFor(all: AppNotification[], recipientId: string | null, filter: NotificationFilter = 'all') {
  return all
    .filter((n) => n.recipientId === recipientId)
    .filter((n) => filter === 'all' || (filter === 'unread' ? !n.read : filter === 'area' ? n.kind === 'area_alert' : filter === 'commute' ? n.kind === 'commute' : n.kind !== 'area_alert' && n.kind !== 'commute'))
    .sort((a, b) => b.createdAt - a.createdAt)
}

/* ---------- Search ---------- */

export interface SearchResults {
  reports: Report[]
  people: Citizen[]
  areas: string[]
}

const normalise = (text: string) => text.toLowerCase().replace(/[-–]/g, ' ')

/** Every word must match somewhere. Title and id matches rank above body matches. */
export function searchCommunity(
  query: string,
  data: Pick<CommunitySnapshot, 'reports' | 'citizens'>,
  areas: string[],
  categories: Category[],
): SearchResults {
  const words = normalise(query).split(/\s+/).filter(Boolean)
  if (!words.length) return { reports: [], people: [], areas: [] }
  const matches = (text: string) => {
    const haystack = normalise(text)
    return words.every((w) => haystack.includes(w))
  }
  const label = (id: CategoryId) => categories.find((c) => c.id === id)?.label ?? ''
  const reports = data.reports
    .filter((r) => matches(`${r.id} ${r.title} ${r.body} ${r.area} ${r.place} ${label(r.category)}`))
    .sort((a, b) => Number(matches(`${b.id} ${b.title}`)) - Number(matches(`${a.id} ${a.title}`)) || b.createdAt - a.createdAt)
  return {
    reports,
    people: data.citizens.filter((c) => !c.hideName && matches(`${c.name} ${c.homeArea ?? ''}`)),
    areas: areas.filter(matches),
  }
}
