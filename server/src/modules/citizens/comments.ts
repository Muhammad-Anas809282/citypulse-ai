import { Router } from 'express'
import { z } from 'zod'
import { commentProblem, identify } from '@/domain/community'
import { isTaken, out } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { Schema } from '../../core/docs'
import { refuse } from '../../core/errors'
import { onceOnly, read } from '../../core/http'
import { spend } from '../../core/limits'
import { tell } from '../../core/notify'
import { currentPlatform } from '../../core/platform'
import { commentView, visibleTo } from '../../core/views'
import { needActive, needCitizen, who } from '../../core/who'
import { readCommentFor } from '../ai/index'
import { afterwards, makeFlag, publishComment, publishFlag } from './publish'

/** The browser names the comment, so a second try is the same comment, and the live copy is known when it comes back. */
const NewComment = z.strictObject({ id: z.uuid(), body: z.string().max(4000), parentId: z.string().max(100).optional() })

/** The AI only asks a person to look. The comment stays until somebody has. */
async function readIt(deps: Deps, comment: Schema['comments']) {
  if (!(await currentPlatform(deps)).settings.readComments) return
  const found = await readCommentFor(deps, comment.body)
  if (!found) return
  const flag = makeFlag({ kind: 'comment', targetId: comment._id, by: 'ai', ...found }, deps.now())
  await deps.on('flags').insertOne(flag)
  publishFlag(deps, flag)
}

/** Public words under a report: writing them, taking them back, and changing one's mind. */
export const commentRoutes = (deps: Deps) => Router()
  .post('/reports/:id/comments', async (req, res) => {
    const citizen = await needActive(deps, res)
    await onceOnly(deps)(req, res, async () => {
      const { id, body, parentId } = read(NewComment, req.body)
      const problem = commentProblem(body)
      if (problem) throw refuse.invalid(problem, { body: problem })
      const report = await deps.on('reports').findOne({ _id: String(req.params.id), ...visibleTo(who(res)) })
      if (!report) throw refuse.missing('This report')
      const parent = parentId === undefined ? null : await deps.on('comments').findOne({ _id: parentId, reportId: report._id, deleted: { $ne: true }, removed: { $ne: true } })
      if (parentId !== undefined && !parent) throw refuse.missing('The comment you are answering')
      await spend(deps, 'comments', citizen._id)
      const comment: Schema['comments'] = {
        _id: id, reportId: report._id, authorId: citizen._id, body: body.trim(), createdAt: deps.now(), helpfulCount: 0,
        // Threads are one level deep on the screens, so an answer to an answer joins the same thread.
        ...(parent && { parentId: parent.parentId ?? parent._id }),
      }
      const name = identify(out(citizen), null).name
      try {
        await deps.together(async (session, later) => {
          await deps.on('comments').insertOne(comment, { session })
          const answered = parent && !parent.official && parent.authorId !== citizen._id ? parent.authorId : null
          if (answered) await tell(deps, session, later, [answered], 'reply', { title: `${name} replied to you`, body: comment.body }, { reportId: report._id })
          if (report.authorId !== citizen._id && report.authorId !== answered) await tell(deps, session, later, [report.authorId], 'reply', { title: `${name} commented on your report`, body: `${report.title}. ${comment.body}` }, { reportId: report._id })
          later(() => publishComment(deps, comment._id))
        })
      } catch (error) {
        throw isTaken(error) ? refuse.conflict('This comment was already sent.') : error
      }
      afterwards(deps, 'reading a comment', () => readIt(deps, comment))
      return { status: 201, body: { comment: commentView(deps, comment, who(res), citizen) } }
    })
  })
  // Taking back one's own words is always allowed, even while an account is paused.
  .delete('/comments/:id', async (req, res) => {
    const { citizenId } = needCitizen(res)
    const { matchedCount } = await deps.on('comments').updateOne({ _id: req.params.id, authorId: citizenId, official: { $ne: true } }, { $set: { deleted: true } })
    if (!matchedCount) throw refuse.missing('This comment')
    await publishComment(deps, req.params.id)
    res.status(204).end()
  })
  .post('/comments/:id/restore', async (req, res) => {
    const { _id: citizenId } = await needActive(deps, res)
    const { matchedCount } = await deps.on('comments').updateOne({ _id: req.params.id, authorId: citizenId, official: { $ne: true } }, { $unset: { deleted: '' } })
    if (!matchedCount) throw refuse.missing('This comment')
    await publishComment(deps, req.params.id)
    res.status(204).end()
  })
