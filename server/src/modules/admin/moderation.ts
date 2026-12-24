import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { isOpen } from '@/domain/community'
import { messageFor, type AdminAction } from '@/domain/messages'
import { refusalOf } from '@/domain/platform'
import { severityOrder } from '@/domain/report'
import type { CategoryId, DepartmentId, Severity, StatusEvent } from '@/domain/types'
import { out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import type { ReportDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { read } from '../../core/http'
import { tell } from '../../core/notify'
import { needAdmin } from '../../core/who'
import { readRiskOf } from '../ai/index'
import { publishReport } from '../citizens/publish'
import { act, Note, othersHold, reasonIn, tellOffice, TURNED_DOWN, type Step } from './common'

/** Decisions about reports, comments and appeals. */

const ReportDecision = z.discriminatedUnion('outcome', [
  z.strictObject({ outcome: z.literal('passed'), category: z.string().max(40), severity: z.enum(severityOrder as [Severity, ...Severity[]]), departmentId: z.string().max(60), note: Note.optional() }),
  z.strictObject({ outcome: z.literal('refused'), note: Note }),
  z.strictObject({ outcome: z.literal('kept') }),
])
const CommentDecision = z.strictObject({ kept: z.boolean(), note: Note.optional() })
const AppealDecision = z.strictObject({ reopened: z.boolean(), note: Note, departmentId: z.string().max(60).optional() })

const decidedAlready = () => refuse.conflict('Somebody has already decided this.')
const aboutReport = (r: Pick<ReportDoc, '_id' | 'title'>) => ({ kind: 'report' as const, id: r._id, label: r.title })

/** Moves a report as a moderator. Null of the database means somebody else was faster. */
async function judge({ deps, session }: Step, report: ReportDoc, status: 'under_review' | 'rejected', note: string, set: Partial<ReportDoc>): Promise<{ after: ReportDoc; event: StatusEvent }> {
  const passedTo = set.departmentId && set.departmentId !== report.departmentId ? set.departmentId : undefined
  const event: StatusEvent = { id: randomUUID(), status, at: deps.now(), by: 'moderator', note, ...(passedTo && { passedTo }) }
  const after = await deps.on('reports').findOneAndUpdate(
    { _id: report._id, version: report.version, status: report.status },
    { $set: { ...set, status }, $push: { history: event }, $inc: { version: 1 } },
    { session, returnDocument: 'after' },
  )
  if (!after) throw refuse.conflict()
  return { after, event }
}

/** Shows the new state on open screens. Why a report was taken down is between its author and the moderators. */
function announce({ deps, later }: Step, before: ReportDoc, after: ReportDoc, event: StatusEvent) {
  later(() => {
    deps.publish([room.citizen(before.authorId), room.moderators], { type: 'status', reportId: before._id, event })
    if (before.visibility !== 'public') return
    const { note: _why, ...bare } = event
    deps.publish(room.everyone, { type: 'status', reportId: before._id, event: after.visibility === 'public' ? event : bare })
  })
}
/** A report nobody could see is public from now on. */
async function open({ deps, later }: Step, doc: ReportDoc) {
  await publishReport(deps, later, doc)
  // The reading may take a while, and nobody has to wait for it.
  if (!doc.risk) later(() => void readRiskOf(deps, doc._id).catch((error) => deps.log({ level: 'error', what: 'risk', report: doc._id, error: String(error) })))
}

/** Closes every open flag on one thing with the same answer. Returns how many there were. */
async function settle({ deps, session, by }: Step, kind: 'report' | 'comment', targetId: string, kept: boolean, note?: string): Promise<number> {
  const decision = { kept, by: by.name, at: deps.now(), ...(note && { note }) }
  return (await deps.on('flags').updateMany({ kind, targetId, state: 'open' }, { $set: { state: 'decided', decision } }, { session })).modifiedCount
}
/** A held report often has no flag of its own. The list of past decisions needs one. */
async function settleHeld(step: Step, report: ReportDoc, kept: boolean, note?: string) {
  if (await settle(step, 'report', report._id, kept, note)) return
  const { deps, session, by } = step
  const at = deps.now()
  await deps.on('flags').insertOne({
    _id: `held-${report._id}-${at}`, kind: 'report', targetId: report._id, by: 'ai', reason: report.triage?.category ? 'unsure' : 'unclear', confidence: report.triage?.confidence,
    at: report.createdAt, decision: { kept, by: by.name, at, ...(note && { note }) }, state: 'decided',
  }, { session })
}

async function tellAbout({ deps, session, later }: Step, action: AdminAction) {
  const message = messageFor(action)
  if (message) await tell(deps, session, later, [message.recipientId], 'status', message, { reportId: message.reportId })
}

async function officeNames({ deps, session }: Step, ids: DepartmentId[]) {
  const found = new Map((await deps.on('departments').find({ _id: { $in: ids } }, { session }).toArray()).map((d) => [d._id, d.shortName]))
  return (id: DepartmentId) => found.get(id)
}

export const moderationRoutes = (deps: Deps) =>
  Router()
    .post('/admin/reports/:id/decision', async (req, res) => {
      const admin = needAdmin(res, 'moderation.review')
      const body = read(ReportDecision, req.body)
      await act(deps, admin, async (step) => {
        const { session } = step
        const report = await deps.on('reports').findOne({ _id: req.params.id }, { session })
        if (!report) throw refuse.missing('This report')
        const held = report.visibility === 'held' && report.status === 'submitted'
        const flagged = !held && report.visibility === 'public' && isOpen(report) && (await deps.on('flags').countDocuments({ kind: 'report', targetId: report._id, state: 'open' }, { session, limit: 1 })) > 0
        const target = aboutReport(report)
        const about = { type: 'report' as const, reportId: report._id, authorId: report.authorId, title: report.title }

        if (body.outcome === 'kept') {
          if (!flagged || !(await settle(step, 'report', report._id, true))) throw decidedAlready()
          tellOffice(step, 'platform')
          return { entry: { area: 'moderation', action: 'Kept a report', target } }
        }
        if (body.outcome === 'refused') {
          const note = reasonIn(body.note)
          if (!held && !flagged) throw decidedAlready()
          const { after, event } = await judge(step, report, 'rejected', note, { visibility: 'refused' })
          await (held ? settleHeld(step, report, false, note) : settle(step, 'report', report._id, false, note))
          await tellAbout(step, { ...about, outcome: 'refused', note })
          announce(step, report, after, event)
          tellOffice(step, 'platform')
          return { entry: { area: 'moderation', action: TURNED_DOWN, target, note } }
        }

        if (!held) throw decidedAlready()
        const { category, severity, departmentId, note } = body
        const nameOf = await officeNames(step, [report.departmentId, departmentId])
        const labels = new Map((await deps.on('categories').find({}, { session }).toArray()).map((c) => [c._id as string, c.label]))
        if (!labels.has(category)) throw refuse.invalid('Choose one of the problems on the list.', { category: 'Choose one of the problems on the list.' })
        if (!nameOf(departmentId)) throw refuse.invalid('Choose a department.', { departmentId: 'Choose a department.' })
        const changes = [
          ...(category !== report.category ? [{ label: 'Problem', before: labels.get(report.category) ?? report.category, after: labels.get(category)! }] : []),
          ...(severity !== report.severity ? [{ label: 'Severity', before: report.severity, after: severity }] : []),
          ...(departmentId !== report.departmentId ? [{ label: 'Department', before: nameOf(report.departmentId) ?? report.departmentId, after: nameOf(departmentId)! }] : []),
        ]
        const { after, event } = await judge(step, report, 'under_review', note || 'A moderator read this and passed it on.', { category: category as CategoryId, severity, departmentId, visibility: 'public' })
        await settleHeld(step, report, true, note)
        await tellAbout(step, { ...about, outcome: 'passed', note })
        await open(step, after)
        announce(step, report, after, event)
        tellOffice(step, 'platform')
        return { entry: { area: 'moderation', action: changes.length ? 'Corrected a report and let it through' : 'Let a report through', target, ...(note && { note }), ...(changes.length && { changes }) } }
      })
      res.json({ done: true })
    })

    .post('/admin/comments/:id/decision', async (req, res) => {
      const admin = needAdmin(res, 'moderation.review')
      const { kept, note: said } = read(CommentDecision, req.body)
      await act(deps, admin, async (step) => {
        const { session, later } = step
        const comment = await deps.on('comments').findOne({ _id: req.params.id }, { session })
        const report = comment && (await deps.on('reports').findOne({ _id: comment.reportId }, { session }))
        if (!comment || !report || comment.deleted) throw refuse.missing('This comment')
        const note = kept ? said || undefined : reasonIn(said)
        if (comment.removed || !(await settle(step, 'comment', comment._id, kept, note))) throw decidedAlready()
        if (!kept) {
          const { modifiedCount } = await deps.on('comments').updateOne({ _id: comment._id, removed: { $ne: true }, deleted: { $ne: true } }, { $set: { removed: true } }, { session })
          if (!modifiedCount) throw refuse.conflict()
          await tellAbout(step, { type: 'comment', commentId: comment._id, authorId: comment.authorId, reportId: report._id, title: report.title, kept, note })
          // Open screens still show the words. This is the same comment without them, and without who wrote it.
          later(() => deps.publish(room.report(report._id), { type: 'comment', comment: { id: comment._id, reportId: report._id, authorId: '', parentId: comment.parentId, body: '', createdAt: comment.createdAt, helpfulCount: comment.helpfulCount, removed: true } }))
        }
        tellOffice(step, 'platform')
        return { entry: { area: 'moderation', action: kept ? 'Kept a comment' : 'Removed a comment', target: aboutReport(report), ...(note && { note }) } }
      })
      res.json({ done: true })
    })

    .post('/admin/appeals/:id/decision', async (req, res) => {
      const admin = needAdmin(res, 'moderation.review')
      const { reopened, note: said, departmentId } = read(AppealDecision, req.body)
      await act(deps, admin, async (step) => {
        const { session, by } = step
        const appeal = await deps.on('appeals').findOne({ _id: req.params.id }, { session })
        const report = appeal && (await deps.on('reports').findOne({ _id: appeal.reportId }, { session }))
        if (!appeal || !report) throw refuse.missing('This appeal')
        const note = reasonIn(said)
        // The report may have moved on since, and then there is nothing left to look at again.
        if (appeal.state !== 'open' || report.status !== 'rejected' || refusalOf(report)?.id !== appeal.refusalId) throw decidedAlready()
        // A second look by the same eyes is none. The report only says that a moderator decided, and the log says who.
        const first = refusalOf(report)!.by === 'moderator' && (await deps.on('auditLog').find({ area: 'moderation', action: TURNED_DOWN, 'target.id': report._id }, { session }).sort({ number: -1 }).limit(1).next())
        const alone = first && first.actorId === by.id
        if (alone && (await othersHold(deps, session, 'moderation.review', [by.id]))) throw refuse.forbidden('You made the first decision, so another administrator has to answer this appeal.')
        const decision = { reopened, by: by.name, at: deps.now(), note }
        const { modifiedCount } = await deps.on('appeals').updateOne({ _id: appeal._id, state: 'open' }, { $set: { state: 'decided', decision } }, { session })
        if (!modifiedCount) throw decidedAlready()
        if (reopened) {
          const to = departmentId ?? report.departmentId
          if (!(await officeNames(step, [to]))(to)) throw refuse.invalid('Choose a department.', { departmentId: 'Choose a department.' })
          const { after, event } = await judge(step, report, 'under_review', note, { departmentId: to, visibility: 'public' })
          if (report.visibility !== 'public') await open(step, after)
          announce(step, report, after, event)
        }
        const { state: _state, refusalId: _refusal, ...plain } = out(appeal)
        await tellAbout(step, { type: 'appeal', appeal: { ...plain, decision }, title: report.title })
        tellOffice(step, 'platform')
        return { entry: { area: 'moderation', action: reopened ? 'Reopened a report after an appeal' : 'Kept a decision after an appeal', target: aboutReport(report), note: alone ? `${note} The same person made the first decision, because no other administrator has this power.` : note } }
      })
      res.json({ done: true })
    })
