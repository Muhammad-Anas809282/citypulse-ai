import type { Filter } from 'mongodb'
import { citizenActivity, emptyEngagement } from '@/domain/community'
import type { Deps } from '../../core/deps'
import type { ReportDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { personIn, withAuthors } from '../../core/views'
import type { Who } from '../../core/who'
import { onePerEach, reportsFor, voices } from './feed'

const MOST = 200

/** A neighbour's public record, as `citizenActivity` shows it. */
export async function profile(deps: Deps, viewer: Who, id: string) {
  const citizen = await deps.on('citizens').findOne({ _id: id })
  const own = viewer.kind === 'citizen' && viewer.citizenId === id
  // Hidden and unknown answer the same, so nobody can tell that a hidden person exists.
  if (!citizen || (citizen.hideName && !own)) throw refuse.missing('This person')
  // What waits for a moderator is between them and the author. It is no part of a public record, whoever reads it.
  const record: Filter<ReportDoc> = own ? {} : { visibility: 'public' }
  const newest = (...more: Filter<ReportDoc>[]) => reportsFor(deps, viewer, record, ...more).sort({ createdAt: -1 }).limit(MOST).toArray()

  const [confirms, said] = await Promise.all([
    deps.on('engagements').find({ citizenId: id, action: 'confirm' }).sort({ at: -1 }).limit(MOST).toArray(),
    deps.on('comments').find({ authorId: id, official: { $ne: true }, deleted: { $ne: true }, removed: { $ne: true } }).sort({ createdAt: -1 }).limit(MOST).toArray(),
  ])
  const confirmedIds = confirms.map((c) => c.targetId)
  const [authored, confirmed, commented] = await Promise.all([
    newest({ authorId: id }),
    newest({ _id: { $in: confirmedIds } }),
    newest({ _id: { $in: said.map((c) => c.reportId) } }),
  ])
  const seen = new Set(commented.map((r) => r._id))
  const all = [...new Map([...authored, ...confirmed, ...commented].map((r) => [r._id, r])).values()]
  const [{ reports, people }, spoken] = await Promise.all([withAuthors(deps, all, viewer), voices(deps, said.filter((c) => seen.has(c.reportId)), viewer)])
  const activity = citizenActivity(id, { reports, comments: spoken.comments, engagement: { [id]: { ...emptyEngagement, confirmed: confirmedIds } } })
  const self = personIn(deps, citizen, viewer, '')
  return {
    citizen: self,
    ...activity,
    // The reports the comments are on, so each one can be named.
    commented: reports.filter((r) => seen.has(r.id)).sort((a, b) => b.createdAt - a.createdAt),
    people: onePerEach(people, spoken.people, [self]),
  }
}
