import type { Commute, Journey } from '@/domain/commute'
import type { AppNotification, Citizen, MediaAsset, Report } from '@/domain/types'
import type { NewReport } from '@/domain/reporting'
import type { CityDataSource, EngagementAction } from '../source'
import { passes } from './account'
import { http, ServerRefusal } from './http'
import type { PlatformSnapshot } from '../platform'
import { hear, type LiveCity } from './socket'

/** B4. What citizens do, answered by the server. Who is asking is never sent: the server knows. */

const at = (path: string, id: string, rest = '') => `${path}/${encodeURIComponent(id)}${rest}`

/** The server makes the report from the draft it read, so it is sent as the id of that reading. */
export type SentReport = NewReport & { triageId?: string }

/** Only what the server asks for. */
const photos = (media: MediaAsset[]) => media.map((m) => (m.source === 'upload' ? { id: m.id, source: m.source, kind: m.kind, fileKey: m.fileKey, alt: m.alt, ...(m.quality && { quality: { dark: m.quality.dark, blurry: m.quality.blurry } }) } : m))

async function setEngagement(_accountId: string, action: EngagementAction, targetId: string, on: boolean): Promise<void> {
  const path = action === 'helpful' ? at('/comments', targetId, '/helpful') : at('/reports', targetId, `/${action}`)
  const totals = await (on ? http.put<{ confirmCount?: number; followerCount?: number }>(path) : http.delete<{ confirmCount?: number; followerCount?: number }>(path))
  // The live line tells the totals only to people who have the report open, so this browser tells itself.
  if (totals?.confirmCount !== undefined && totals.followerCount !== undefined) hear({ type: 'counts', reportId: targetId, confirmCount: totals.confirmCount, followerCount: totals.followerCount })
}

/** A session can end between two requests. Then there is nothing of one's own, which is an answer and not a failure. */
const orNone = <T>(none: T) => (error: unknown): T => {
  if (error instanceof ServerRefusal && (error.status === 401 || error.status === 403)) return none
  throw error
}

export const citizens = {
  loadOpenPlatform: async (citizen) => {
    const [open, { appeals }] = await Promise.all([http.get<Pick<PlatformSnapshot, 'rules' | 'settings' | 'zones'>>('/platform/public'), citizen ? http.get<Pick<PlatformSnapshot, 'appeals'>>('/me/appeals').catch(orNone({ appeals: [] })) : { appeals: [] }])
    return { flags: [], requests: [], staff: [], revoked: [], departments: [], owners: {}, audit: [], ...open, appeals }
  },

  loadTravel: async () => {
    const [{ commutes }, { journeys }] = await Promise.all([http.get<{ commutes: Commute[] }>('/me/commutes').catch(orNone({ commutes: [] })), http.get<{ journeys: Journey[] }>('/me/journeys').catch(orNone({ journeys: [] }))])
    return { commutes, journeys }
  },
  saveCommute: ({ id, ownerId: _, createdAt: __, ...commute }) => http.put(at('/me/commutes', id), commute),
  removeCommute: (id) => http.delete(at('/me/commutes', id)),
  addJourney: ({ ownerId: _, ...journey }) => http.post('/me/journeys', journey),
  clearJourneys: () => http.delete('/me/journeys'),

  /** Needs the proof that `auth.verifyCode` kept. It also signs the person in. */
  createCitizen: async ({ name }) => {
    const made = await http.post<{ citizen: Citizen; notifications: AppNotification[] }>('/auth/register', { proof: passes.join, name })
    passes.join = ''
    return made
  },
  saveProfile: async (_citizenId, changes) => void (await http.patch('/me', changes)),
  markRead: (ids, read) => http.post('/me/notifications/read', { ids, read }),

  setEngagement,
  followReport: (accountId, report) => setEngagement(accountId, 'follow', report.id, true),
  addComment: async ({ id, body, parentId }, report) => void (await http.post(at('/reports', report.id, '/comments'), { id, body, parentId }, { key: id })),
  removeComment: (id) => http.delete(at('/comments', id)),
  restoreComment: (id) => http.post(at('/comments', id, '/restore')),

  submitReport: async (report) => {
    const { triageId, title, category, severity, departmentId, media }: SentReport = report
    if (!triageId) throw new ServerRefusal(409, 'check_again', 'Your report has to be checked once more before it can be sent.')
    // One reading makes one report. A second try after a lost answer gets the first report back.
    const made = await http.post<{ report: Report }>('/reports', { triageId, choices: { title, category, severity, departmentId }, media: photos(media) }, { key: triageId })
    return made.report
  },
  answerResolution: async (report, { id, status, note }) => void (await http.post(at('/reports', report.id, '/answer'), { id, fixed: status === 'confirmed', note })),

  sendFlag: ({ kind, targetId, reason, note }) => http.post('/flags', { kind, targetId, reason, note }),
  sendAppeal: async ({ reportId, body }) => void (await http.post('/appeals', { reportId, body })),
  askForAccess: ({ name, staffNo, email, title, departmentId }) => http.post('/staff-requests', { name, staffNo, email, title, departmentId }),
} satisfies Partial<CityDataSource> & Pick<LiveCity, 'loadOpenPlatform'>
