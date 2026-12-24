import { activeSignals } from '@/domain/city'
import { reminderMessage } from '@/domain/messages'
import { newOrder } from '@/domain/operations'
import { isSuspended } from '@/domain/platform'
import type { Report } from '@/domain/types'
import { out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import { tell } from '../../core/notify'
import { failed } from './lease'

/** Uploads nobody used. The work is the photo module's, loaded only when it is wanted. */
export async function sweepUploads(deps: Deps): Promise<void> {
  const { sweepMedia } = await import('../media/sweep')
  await sweepMedia(deps)
}

/** A shorter time set for journeys also counts for those already stored. The rule is the travel module's. */
export async function forgetJourneys(deps: Deps): Promise<void> {
  const { forgetOldJourneys } = await import('../citizens/travel')
  await forgetOldJourneys(deps)
}

/** A road notice comes down when its report is dealt with. The desk does that; this catches what it missed. */
export async function takeDownNotices(deps: Deps): Promise<void> {
  const up = await deps.on('roadNotices').find({ takenDownAt: null }).toArray()
  if (!up.length) return
  const reports = await deps.on('reports').find({ _id: { $in: up.flatMap((n) => n.reportIds) } }, { projection: { status: 1 } }).toArray()
  const standing = new Set(activeSignals(up.map(out), reports.map((r) => out(r) as Report)).map((s) => s.id))
  const over = up.filter((n) => !standing.has(n._id)).map((n) => n._id)
  if (!over.length) return
  const { modifiedCount } = await deps.on('roadNotices').updateMany({ _id: { $in: over }, takenDownAt: null }, { $set: { takenDownAt: deps.now() } })
  if (modifiedCount) deps.publish(room.everyone, { type: 'changed', what: 'city' })
}

const WAITED = 2 * 86_400_000

/** A repair that has waited two days for its author's answer is asked about once. */
export async function remindAboutRepairs(deps: Deps): Promise<void> {
  const waiting = await deps.on('reports').find({ status: 'resolved' }, { projection: { title: 1, departmentId: 1, authorId: 1, history: 1 } }).toArray()
  if (!waiting.length) return
  const departments = new Map((await deps.on('departments').find().toArray()).map((d) => [d._id, d.shortName]))
  for (const report of waiting) {
    try {
      const now = deps.now()
      const fixed = report.history.findLast((e) => e.status === 'resolved')?.at
      if (fixed === undefined || now - fixed <= WAITED) continue
      // Someone whose account is paused cannot answer, so is not asked to.
      const author = await deps.on('citizens').findOne({ _id: report.authorId }, { projection: { suspension: 1 } })
      if (!author || isSuspended(author, now)) continue
      await deps.together(async (session, later) => {
        const its = { reportId: report._id, departmentId: report.departmentId }
        const orders = deps.on('workOrders')
        const order = await orders.findOne(its, { session, projection: { remindedAt: 1 } })
        // Asked since it was fixed, by this job or by the desk.
        if ((order?.remindedAt ?? 0) >= fixed) return
        if (!await deps.on('reports').countDocuments({ _id: report._id, status: 'resolved' }, { session })) return
        const { id: _id, reportId: _report, departmentId: _department, ...blank } = newOrder({ id: report._id, departmentId: report.departmentId }, now)
        await orders.updateOne(its, { $set: { remindedAt: now }, $setOnInsert: { _id, ...blank } }, { upsert: true, session })
        await tell(deps, session, later, [report.authorId], 'status', reminderMessage(report, (id) => departments.get(id) ?? 'The department'), { reportId: report._id })
      })
    } catch (error) {
      failed(deps, 'reminders', error)
    }
  }
}
