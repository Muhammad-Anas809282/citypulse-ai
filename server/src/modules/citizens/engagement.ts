import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { canConfirm, isOpen } from '@/domain/community'
import { statusOrder } from '@/domain/report'
import { isTaken, out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import type { EngagementDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { visibleTo } from '../../core/views'
import { needActive, who } from '../../core/who'

type Action = EngagementDoc['action']
/** Which total goes up. Saving is private, so nobody counts it. */
const totals = { confirm: 'confirmCount', follow: 'followerCount' } as const
const open = statusOrder.filter((status) => isOpen({ status }))

/** Confirming, saving, following and finding something helpful. Doing it twice, or twice at once, is doing it once. */
export const engagementRoutes = (deps: Deps) => {
  /** Notes it, or takes it back, and says whether anything changed. `count` runs in the same transaction. */
  async function mark(citizenId: string, action: Action, targetId: string, on: boolean, count: (by: 1 | -1, session: Parameters<Parameters<Deps['together']>[0]>[0]) => Promise<void>): Promise<boolean> {
    try {
      return await deps.together(async (session) => {
        const key = { citizenId, action, targetId }
        const changed = on
          ? (await deps.on('engagements').updateOne(key, { $setOnInsert: { _id: randomUUID(), at: deps.now() } }, { session, upsert: true })).upsertedCount
          : (await deps.on('engagements').deleteOne(key, { session })).deletedCount
        if (changed) await count(on ? 1 : -1, session)
        return changed > 0
      })
    } catch (error) {
      // The same press arrived twice at one moment, and the other one was counted.
      if (isTaken(error)) return false
      throw error
    }
  }

  async function onReport(reportId: string, action: 'confirm' | 'save' | 'follow', on: boolean, viewer: ReturnType<typeof who>, citizenId: string) {
    const report = await deps.on('reports').findOne({ _id: reportId, ...visibleTo(viewer) })
    if (!report) throw refuse.missing('This report')
    if (action === 'confirm') {
      if (on && report.authorId === citizenId) throw refuse.forbidden('You cannot confirm your own report.')
      if (!canConfirm(out(report), citizenId)) throw refuse.conflict('This report is closed, so its confirmations stand.')
    }
    const changed = await mark(citizenId, action, reportId, on, async (by, session) => {
      if (action === 'save') return
      // Asked again here: a department may have closed it a moment ago.
      const { matchedCount } = await deps.on('reports').updateOne({ _id: reportId, ...(action === 'confirm' && { status: { $in: open } }) }, { $inc: { [totals[action]]: by } }, { session })
      if (!matchedCount) throw refuse.conflict('This report is closed, so its confirmations stand.')
    })
    const { confirmCount, followerCount } = (await deps.on('reports').findOne({ _id: reportId }, { projection: { confirmCount: 1, followerCount: 1 } })) ?? report
    if (changed && action !== 'save') deps.publish(report.visibility === 'public' ? room.report(reportId) : room.citizen(report.authorId), { type: 'counts', reportId, confirmCount, followerCount })
    return { confirmCount, followerCount }
  }

  async function onComment(commentId: string, on: boolean, viewer: ReturnType<typeof who>, citizenId: string) {
    const comment = await deps.on('comments').findOne({ _id: commentId, deleted: { $ne: true }, removed: { $ne: true } })
    if (!comment || !(await deps.on('reports').countDocuments({ _id: comment.reportId, ...visibleTo(viewer) }))) throw refuse.missing('This comment')
    if (!comment.official && comment.authorId === citizenId) throw refuse.forbidden('You cannot mark your own comment as helpful.')
    await mark(citizenId, 'helpful', commentId, on, async (by, session) => void (await deps.on('comments').updateOne({ _id: commentId }, { $inc: { helpfulCount: by } }, { session })))
    return { helpfulCount: (await deps.on('comments').findOne({ _id: commentId }))?.helpfulCount ?? 0 }
  }

  const router = Router()
  for (const on of [true, false]) {
    const method = on ? 'put' : 'delete'
    for (const action of ['confirm', 'save', 'follow'] as const) {
      router[method](`/reports/:id/${action}`, async (req, res) => {
        const { _id } = await needActive(deps, res)
        res.json(await onReport(String(req.params.id), action, on, who(res), _id))
      })
    }
    router[method]('/comments/:id/helpful', async (req, res) => {
      const { _id } = await needActive(deps, res)
      res.json(await onComment(String(req.params.id), on, who(res), _id))
    })
  }
  return router
}
