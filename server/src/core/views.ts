import type { Filter } from 'mongodb'
import type { Citizen, Comment, Report } from '@/domain/types'
import { hashOf } from './crypto'
import type { Deps } from './deps'
import { out } from './db'
import type { CitizenDoc, ReportDoc, Stored } from './docs'
import { may, type Who } from './who'

/**
 * The only way a report, a comment or a person leaves the server. Each view names what it sends, so a field
 * added to a document stays private until someone decides otherwise.
 */

const isMe = (viewer: Who, citizenId: string) => viewer.kind === 'citizen' && viewer.citizenId === citizenId

/* ---------- People ---------- */

const quiet = { bio: '', followedAreas: [], interests: [], alerts: { replies: false, statusChanges: false, areaAlerts: false }, onboarded: true }

/** Someone's id in one place. A hidden person gets another id for every report, so nobody can follow them from one to the next. */
export const aliasOf = (deps: Pick<Deps, 'config'>, citizen: Pick<CitizenDoc, '_id' | 'hideName'>, viewer: Who, reportId: string): string =>
  citizen.hideName && !isMe(viewer, citizen._id) && !may(viewer, 'people.manage') ? `hidden-${hashOf(deps.config.APP_SECRET, 'alias', `${citizen._id}|${reportId}`).slice(0, 16)}` : citizen._id

/** A person beside one of their reports or comments. */
export function personIn(deps: Pick<Deps, 'config'>, citizen: CitizenDoc, viewer: Who, reportId: string): Citizen {
  if (isMe(viewer, citizen._id)) return out(citizen)
  const id = aliasOf(deps, citizen, viewer, reportId)
  const { homeArea, hideName, joinedAt, suspension } = citizen
  // An administrator sees that a name is hidden. The name itself is asked for separately, and that is written down.
  if (hideName) return { ...quiet, id, name: '', homeArea, hideName, joinedAt: 0, ...(may(viewer, 'people.manage') && { joinedAt, suspension }) }
  return { ...quiet, id, name: citizen.name, bio: citizen.bio, homeArea, hideName, joinedAt, ...(may(viewer, 'people.manage') && { suspension }) }
}

/* ---------- Reports ---------- */

/** Which reports someone may see at all. Every query for reports starts with this. */
export function visibleTo(viewer: Who): Filter<ReportDoc> {
  if (viewer.kind === 'citizen') return { $or: [{ visibility: 'public' }, { authorId: viewer.citizenId }] }
  if (may(viewer, 'moderation.review')) return {}
  // A held report has no department yet, so officials do not see it.
  return { visibility: 'public' }
}

export function reportView(deps: Pick<Deps, 'config'>, doc: ReportDoc, viewer: Who, author: Pick<CitizenDoc, '_id' | 'hideName'> | undefined): Report {
  const { _id, title, body, area, place, position, category, severity, status, departmentId, authorId, createdAt, media, confirmCount, followerCount, history, triage } = doc
  return {
    id: _id, title, body, area, place, position, category, severity, status, departmentId, createdAt, media, confirmCount, followerCount, history, triage,
    // An author who is gone counts as hidden.
    authorId: aliasOf(deps, author ?? { _id: authorId, hideName: true }, viewer, _id),
  }
}

/* ---------- Comments ---------- */

export function commentView(deps: Pick<Deps, 'config'>, doc: Stored<Comment>, viewer: Who, author: Pick<CitizenDoc, '_id' | 'hideName'> | undefined): Comment {
  const { _id, reportId, authorId, official, parentId, body, createdAt, helpfulCount, deleted, removed } = doc
  const gone = (deleted && !isMe(viewer, authorId)) || (removed && !may(viewer, 'moderation.review'))
  return { id: _id, reportId, official, parentId, body: gone ? '' : body, createdAt, helpfulCount, deleted, removed, authorId: official ? authorId : aliasOf(deps, author ?? { _id: authorId, hideName: true }, viewer, reportId) }
}

/** Reports with the people who wrote them, ready to send. */
export async function withAuthors(deps: Deps, docs: ReportDoc[], viewer: Who): Promise<{ reports: Report[]; people: Citizen[] }> {
  const authors = new Map((await deps.on('citizens').find({ _id: { $in: [...new Set(docs.map((d) => d.authorId))] } }).toArray()).map((c) => [c._id, c]))
  const people = new Map<string, Citizen>()
  for (const d of docs) {
    const author = authors.get(d.authorId)
    if (author) { const p = personIn(deps, author, viewer, d._id); people.set(p.id, p) }
  }
  return { reports: docs.map((d) => reportView(deps, d, viewer, authors.get(d.authorId))), people: [...people.values()] }
}
