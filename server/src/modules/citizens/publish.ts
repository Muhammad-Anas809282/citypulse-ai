import { randomUUID } from 'node:crypto'
import type { Message } from '@/domain/messages'
import type { Citizen, CommunityEvent } from '@/domain/types'
import { room, type Deps } from '../../core/deps'
import type { CitizenDoc, FlagDoc, ReportDoc } from '../../core/docs'
import { out } from '../../core/db'
import { tell } from '../../core/notify'
import { commentView, personIn, reportView } from '../../core/views'
import type { Who } from '../../core/who'

export type Later = (then: () => void | Promise<void>) => void

/**
 * A live event reaches many people at once, so it holds what a guest may see. Only a room of one person
 * gets what is theirs.
 */
const guest: Who = { kind: 'guest' }

const reportEvent = (deps: Deps, doc: ReportDoc, viewer: Who, author: CitizenDoc | null): CommunityEvent => ({ type: 'report', report: reportView(deps, doc, viewer, author ?? undefined), people: author ? [personIn(deps, author, viewer, doc._id)] : [] })

/** The author's other devices hear of it first, because theirs is the fuller copy and a browser keeps the first one it gets. */
export function tellAuthor(deps: Deps, doc: ReportDoc, author: CitizenDoc | null) {
  if (author) deps.publish(room.citizen(author._id), reportEvent(deps, doc, { kind: 'citizen', citizenId: author._id, sessionId: '' }, author))
}

/** B4. Tells everyone about a report that has just become visible to them. */
export async function publishReport(deps: Deps, later: Later, doc: ReportDoc): Promise<void> {
  later(async () => {
    // The report is saved by now. If nobody can be told, that must not look like a failure to whoever sent it.
    try {
      const author = await deps.on('citizens').findOne({ _id: doc.authorId })
      tellAuthor(deps, doc, author)
      deps.publish(room.everyone, reportEvent(deps, doc, guest, author))
      await warnNeighbours(deps, doc)
    } catch (error) {
      deps.log({ level: 'error', message: 'A report was not announced', error: String(error) })
    }
  })
}

/** "Something serious happens nearby": for people who live in the area or follow it, and only for what cannot wait. */
async function warnNeighbours(deps: Deps, { _id, title, place, area, severity, authorId }: ReportDoc) {
  if (severity !== 'high' && severity !== 'critical') return
  const near = await deps.on('citizens').find({ _id: { $ne: authorId }, $or: [{ homeArea: area }, { followedAreas: area }] }, { projection: { _id: 1 } }).toArray()
  const words: Message = { title: severity === 'critical' ? `Danger reported in ${area}` : `Something serious in ${area}`, body: `${title}. ${place}.` }
  await tell(deps, undefined, (then) => void then(), near.map((c) => c._id), 'area_alert', words, { reportId: _id, area })
}

/** A comment as everyone reading the report hears it, with who wrote it. `people` is more than the core's event promises: without it, a newcomer would look like someone who left. */
export async function publishComment(deps: Deps, commentId: string): Promise<void> {
  const comment = await deps.on('comments').findOne({ _id: commentId })
  const report = comment && await deps.on('reports').findOne({ _id: comment.reportId }, { projection: { visibility: 1, authorId: 1 } })
  if (!comment || !report) return
  const author = comment.official ? null : await deps.on('citizens').findOne({ _id: comment.authorId })
  const event: CommunityEvent & { people: Citizen[] } = { type: 'comment', comment: commentView(deps, comment, guest, author ?? undefined), people: author ? [personIn(deps, author, guest, comment.reportId)] : [] }
  deps.publish(report.visibility === 'public' ? room.report(comment.reportId) : room.citizen(report.authorId), event)
}

/** A request for a moderator to look at something. */
export function makeFlag(flag: Omit<FlagDoc, '_id' | 'state' | 'at'>, at: number): FlagDoc {
  return { _id: randomUUID(), ...flag, at, state: 'open' }
}
export const publishFlag = (deps: Deps, { state: _, ...flag }: FlagDoc) => deps.publish(room.moderators, { type: 'flag', flag: out(flag) })

/** Work that goes on after the answer has left. It has nobody to complain to, so it writes down what went wrong. */
export function afterwards(deps: Deps, what: string, work: () => Promise<void>): void {
  void work().catch((error) => deps.log({ level: 'error', message: `Not finished: ${what}`, error: String(error?.stack ?? error) }))
}
