import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { checklists } from '@/config/work'
import { isOpen } from '@/domain/community'
import { stepMessages } from '@/domain/messages'
import { declineReasons, mayHandle, noteProblem, passReasons, proofProblem, PROOF_MAX, stageOf, type WorkOrder } from '@/domain/operations'
import { statusOrder } from '@/domain/report'
import type { Comment, Report, StatusEvent } from '@/domain/types'
import { room, type Deps } from '../../core/deps'
import type { ReportDoc, Stored } from '../../core/docs'
import { refuse } from '../../core/errors'
import { followersOf, tell } from '../../core/notify'
import { commentView, withAuthors } from '../../core/views'
import { claimMedia } from '../media/claim'
import { checkVisit, Plan } from './crew'
import { dropNotice } from './notices'
import { editOrder, lineBy, nameOf, orderView, ownReport, publicProblem, settled, type Desk } from './own'

const Photo = z.strictObject({
  id: z.string().max(100), kind: z.literal('image'), source: z.literal('upload'), fileKey: z.string().max(200), alt: z.string().max(300),
  quality: z.strictObject({ dark: z.boolean(), blurry: z.boolean() }).optional(),
})
export const Move = z.strictObject({
  /** The website's own id for this step. The same step coming back over the live line is then known already. */
  id: z.uuid().optional(),
  /** The last step of the report the official was looking at. If there is a newer one, they decided about something else. */
  after: z.string().max(100).nullable(),
  status: z.enum(statusOrder),
  note: z.string().trim().max(1000),
  media: z.array(Photo).max(20).optional(),
  passedTo: z.string().min(1).max(60).optional(),
  /** Accept and send someone in one step. */
  plan: Plan.optional(),
  /** The website's id for the line this step writes in the log. */
  lineId: z.uuid().optional(),
})
type Move = z.output<typeof Move>

/** The person's own words, without the reason they picked from the list. */
const ownWords = (note: string) => {
  const reason = [...passReasons, ...declineReasons].find((r) => note.startsWith(`${r}. `))
  return reason ? note.slice(reason.length + 2) : note
}

/** What the step means for the crew's record. Null when it leaves the record as it is. */
async function onOrder(deps: Deps, desk: Desk, session: Parameters<typeof editOrder>[1], before: ReportDoc, { status, plan, lineId }: Move): Promise<WorkOrder | null> {
  const say = (body: string) => lineBy(deps, desk, body, { id: lineId })
  if (status === 'in_progress') return editOrder(deps, session, before, () => ({ line: say('Crew is on site.') }))
  if (status === 'resolved') return editOrder(deps, session, before, () => ({ set: { done: checklists[before.category].map((s) => s.id) }, line: say('Marked as fixed, with proof.') }))
  if (status !== 'assigned') return null
  const again = stageOf(before, undefined) === 'returned'
  const current = await deps.on('workOrders').findOne({ reportId: before._id, departmentId: desk.departmentId }, { session })
  const officer = plan && (await checkVisit(deps, session, desk, plan.officerId, plan.plannedFor, current?.officerId ?? null))
  return editOrder(deps, session, before, () => ({
    set: { ...(plan ?? { officerId: null, plannedFor: null }), done: [], ...(!again && { createdAt: deps.now() }) },
    line: say(again ? (officer ? `Sent back out with ${officer}.` : 'Taken on again. Waiting for an officer.') : officer ? `Accepted, and given to ${officer}.` : 'Accepted. Waiting for an officer.'),
  }))
}

/**
 * A department takes a step on its report: accepts it, passes it on, turns it down, starts or finishes.
 * The status, its history, the work order, the public word and the messages are saved together or not at all.
 */
export const makeMove = (deps: Deps, desk: Desk, reportId: string, move: Move): Promise<{ report: Report; order: WorkOrder | null }> =>
  settled(async () => {
    const { status, note, passedTo, media = [], plan } = move
    const { doc, order } = await deps.together(async (session, later) => {
      const reports = deps.on('reports')
      // Sent twice, because the first answer never arrived. It is done, so nothing happens again.
      const done = move.id && (await reports.findOne({ _id: reportId, history: { $elemMatch: { id: move.id, by: desk.departmentId, status } } }, { session }))
      if (done) {
        const kept = await deps.on('workOrders').findOne({ reportId, departmentId: desk.departmentId }, { session })
        return { doc: done, order: kept && orderView(kept) }
      }
      const before = await ownReport(deps, desk, reportId, session)
      if ((before.history.at(-1)?.id ?? null) !== move.after) throw refuse.conflict()
      if (!mayHandle(before, desk.departmentId, { status, passedTo })) throw refuse.conflict('That step is not possible from where this report is now.')
      if (passedTo && !(await deps.on('departments').countDocuments({ _id: passedTo }, { session }))) throw refuse.invalid('Choose a department from the list.', { passedTo: 'Not a department.' })
      const wrong = noteProblem(ownWords(note)) ?? publicProblem(note)
      if (wrong) throw refuse.invalid(wrong, { note: wrong })
      if (plan && status !== 'assigned') throw refuse.invalid('Only work that is being accepted can be planned.')
      if (media.length && status !== 'resolved') throw refuse.invalid('Photos of the work belong to the finished job.')
      const unproven = status === 'resolved' ? proofProblem(media) : null
      if (unproven) throw refuse.invalid(unproven, { media: unproven })

      const proof = media.length ? await claimMedia(deps, session, { id: desk.staffId, kind: 'staff' }, media, reportId, PROOF_MAX) : undefined
      const at = deps.now()
      const event: StatusEvent = { id: move.id ?? randomUUID(), status, at, by: desk.departmentId, note, ...(proof && { media: proof }), ...(passedTo && { passedTo }) }
      const doc = await reports.findOneAndUpdate(
        { _id: reportId, version: before.version, status: before.status, departmentId: desk.departmentId },
        { $set: { status, departmentId: passedTo ?? desk.departmentId }, $push: { history: event }, $inc: { version: 1 } },
        { session, returnDocument: 'after' },
      )
      if (!doc) throw refuse.conflict()
      const order = await onOrder(deps, desk, session, before, move)
      later(() => deps.publish(room.everyone, { type: 'status', reportId, event }))

      // The words take a citizen's last step for an answer to a repair. On a report nobody has read yet, it is only the report itself.
      const words = stepMessages(before.status === 'submitted' ? { ...before, history: [] } : before, event, await nameOf(deps, session))
      if (words) {
        const comment: Stored<Comment> = { _id: randomUUID(), reportId, authorId: desk.departmentId, official: true, body: note, createdAt: at, helpfulCount: 0 }
        await deps.on('comments').insertOne(comment, { session })
        later(() => deps.publish(room.report(reportId), { type: 'comment', comment: commentView(deps, comment, { kind: 'guest' }, undefined) }))
        await tell(deps, session, later, [before.authorId], 'status', words.author, { reportId })
        await tell(deps, session, later, (await followersOf(deps, reportId, session)).filter((id) => id !== before.authorId), 'status', words.follower, { reportId })
      }
      // Nobody works there any more, or somebody else will. Either way this department's word to drivers has run out.
      if (!isOpen(doc) || passedTo) await dropNotice(deps, session, later, reportId)
      return { doc, order }
    })
    const { reports: [report] } = await withAuthors(deps, [doc], desk)
    return { report: report!, order }
  })
