import type { IndexDescription } from 'mongodb'
import type { Database } from './db'
import type { Name } from './docs'

const soon: IndexDescription = { key: { expiresAt: 1 }, expireAfterSeconds: 0 }

/** Every index, with the question it answers. Running it again changes nothing. */
export const indexes: Partial<Record<Name, IndexDescription[]>> = {
  citizens: [{ key: { homeArea: 1 } }, { key: { followedAreas: 1 } }],
  identities: [{ key: { kind: 1, valueHash: 1 }, unique: true }, { key: { citizenId: 1 } }],
  staff: [{ key: { staffNo: 1 }, unique: true }, { key: { departmentId: 1 } }],
  codes: [soon],
  sessions: [soon, { key: { kind: 1, subjectId: 1 } }],
  roster: [{ key: { departmentId: 1, staffNo: 1 }, unique: true }],
  staffRequests: [{ key: { staffNo: 1 }, unique: true, partialFilterExpression: { state: 'open' }, name: 'one_open_request' }, { key: { state: 1, at: 1 } }],
  reports: [
    { key: { location: '2dsphere' } },
    { key: { visibility: 1, createdAt: -1 } },
    { key: { departmentId: 1, status: 1, createdAt: -1 } },
    { key: { authorId: 1, createdAt: -1 } },
    { key: { area: 1, createdAt: -1 } },
    { key: { category: 1, status: 1 } },
    // `none`: English stemming would damage Roman Urdu.
    { key: { title: 'text', body: 'text', place: 'text' }, default_language: 'none', weights: { title: 5, place: 3, body: 1 }, name: 'words' },
  ],
  comments: [{ key: { reportId: 1, createdAt: 1 } }, { key: { authorId: 1, createdAt: -1 } }],
  engagements: [{ key: { citizenId: 1, action: 1, targetId: 1 }, unique: true }, { key: { targetId: 1, action: 1 } }],
  notifications: [{ key: { recipientId: 1, createdAt: -1 } }, { key: { recipientId: 1 }, partialFilterExpression: { read: false }, name: 'unread' }],
  // No expiry: `sweepMedia` removes the file first and the row after, so a file is never left behind unseen.
  media: [{ key: { reportId: 1 } }, { key: { ownerId: 1 } }],
  departments: [{ key: { shortName: 1 }, unique: true, collation: { locale: 'en', strength: 2 } }],
  categories: [{ key: { departmentId: 1 } }],
  workOrders: [{ key: { reportId: 1, departmentId: 1 }, unique: true }, { key: { officerId: 1, plannedFor: 1 } }, { key: { departmentId: 1 } }],
  officers: [{ key: { departmentId: 1, zoneId: 1 } }, { key: { location: '2dsphere' } }],
  deskReads: [{ key: { staffId: 1, departmentId: 1 }, unique: true }],
  districts: [{ key: { border: '2dsphere' } }],
  zones: [{ key: { departmentId: 1 } }],
  signals: [{ key: { kind: 1, updatedAt: -1 } }],
  roadNotices: [{ key: { takenDownAt: 1 } }, { key: { departmentId: 1 } }],
  pulseDays: [{ key: { at: -1 } }],
  commutes: [{ key: { ownerId: 1 } }, { key: { nextDueAt: 1 } }],
  journeys: [soon, { key: { ownerId: 1, startedAt: -1 } }],
  flags: [{ key: { targetId: 1, by: 1 }, unique: true, partialFilterExpression: { state: 'open' }, name: 'one_open_flag' }, { key: { state: 1, at: 1 } }],
  appeals: [{ key: { reportId: 1, refusalId: 1 }, unique: true }, { key: { state: 1, at: 1 } }, { key: { citizenId: 1 } }],
  auditLog: [{ key: { number: 1 }, unique: true }, { key: { area: 1, at: -1 } }, { key: { actorId: 1, at: -1 } }],
  modelRuns: [{ key: { task: 1, at: -1 } }, { key: { reportId: 1 } }],
  aiSpend: [soon],
  limits: [soon],
  idempotency: [soon],
  tickets: [soon],
  pushSubscriptions: [{ key: { endpoint: 1 }, unique: true }, { key: { citizenId: 1 } }],
}

export async function makeIndexes({ db }: Pick<Database, 'db'>): Promise<void> {
  for (const [name, list] of Object.entries(indexes)) await db.collection(name).createIndexes(list)
}
