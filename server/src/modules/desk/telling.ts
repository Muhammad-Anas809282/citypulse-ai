import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { reminderMessage, updateMessage } from '@/domain/messages'
import type { WorkOrder } from '@/domain/operations'
import type { Comment } from '@/domain/types'
import { room, type Deps } from '../../core/deps'
import type { Stored } from '../../core/docs'
import { refuse } from '../../core/errors'
import { followersOf, tell } from '../../core/notify'
import { commentView } from '../../core/views'
import { Line } from './orders'
import { editOrder, lineBy, nameOf, ownReport, publicProblem, settled, type Desk } from './own'

export const Update = Line.extend({ lineId: z.uuid().optional() })
export const Reminder = z.strictObject({ lineId: z.uuid().optional() })

const DAY = 86_400_000

/** A department's public word on its report. It stands in the log too, so the desk can see what people were told. */
export const postUpdate = (deps: Deps, desk: Desk, reportId: string, { id = randomUUID(), body, lineId }: z.output<typeof Update>): Promise<{ comment: Comment; order: WorkOrder }> =>
  settled(() => deps.together(async (session, later) => {
    const report = await ownReport(deps, desk, reportId, session)
    const wrong = publicProblem(body)
    if (wrong) throw refuse.invalid(wrong, { body: wrong })
    const guest = { kind: 'guest' } as const
    const before = await deps.on('comments').findOne({ _id: id }, { session })
    if (before) {
      if (before.reportId !== reportId || before.authorId !== desk.departmentId) throw refuse.conflict('That update could not be posted. Try again.')
      return { comment: commentView(deps, before, guest, undefined), order: await editOrder(deps, session, report, () => ({})) }
    }
    const comment: Stored<Comment> = { _id: id, reportId, authorId: desk.departmentId, official: true, body, createdAt: deps.now(), helpfulCount: 0 }
    await deps.on('comments').insertOne(comment, { session })
    const order = await editOrder(deps, session, report, () => ({ line: lineBy(deps, desk, body, { id: lineId, shared: true }) }))
    const shown = commentView(deps, comment, guest, undefined)
    later(() => deps.publish(room.report(reportId), { type: 'comment', comment: shown }))
    await tell(deps, session, later, [report.authorId, ...(await followersOf(deps, reportId, session))], 'official', updateMessage(report, body, await nameOf(deps, session)), { reportId })
    return { comment: shown, order }
  }))

/** Asks whoever sent it whether the fix worked. Once a day is a question. More is a nuisance. */
export const remind = (deps: Deps, desk: Desk, reportId: string, { lineId }: z.output<typeof Reminder>): Promise<{ order: WorkOrder }> =>
  settled(() => deps.together(async (session, later) => {
    const report = await ownReport(deps, desk, reportId, session)
    if (report.status !== 'resolved') throw refuse.conflict('Nobody is waiting for an answer on this report.')
    const now = deps.now()
    const order = await editOrder(deps, session, report, ({ remindedAt }) => {
      if (remindedAt && now - remindedAt <= DAY) throw refuse.conflict('They were asked in the last day. Give them time to look.')
      return { set: { remindedAt: now }, line: lineBy(deps, desk, 'Asked the citizen for an answer.', { id: lineId }) }
    })
    await tell(deps, session, later, [report.authorId], 'status', reminderMessage(report, await nameOf(deps, session)), { reportId })
    return { order }
  }))
