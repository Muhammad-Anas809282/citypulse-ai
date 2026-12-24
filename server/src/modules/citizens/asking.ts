import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { mayAppeal, reasonProblem, refusalOf, staffRequestProblems } from '@/domain/platform'
import { isTaken, out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import type { AppealDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { read, visitorOf } from '../../core/http'
import { spend } from '../../core/limits'
import { visibleTo } from '../../core/views'
import { needActive, who } from '../../core/who'
import { makeFlag, publishFlag } from './publish'

const Id = z.string().min(1).max(100)
/** The AI's own reasons are not a citizen's to give. */
const NewFlag = z.strictObject({ kind: z.enum(['report', 'comment']), targetId: Id, reason: z.enum(['insult', 'selling', 'private', 'false', 'other']), note: z.string().trim().max(200, 'Shorten this to 200 characters.').optional() })
const NewAppeal = z.strictObject({ reportId: Id, body: z.string().max(2000) })
const text = z.string().trim().max(120)
const NewRequest = z.strictObject({ name: text, staffNo: text.toUpperCase(), email: text.max(254), title: text, departmentId: Id })

/** Asking a person to look: at something that should not be here, at a decision, or at a staff card. */
export const askingRoutes = (deps: Deps) => Router()
  .post('/flags', async (req, res) => {
    const citizen = await needActive(deps, res)
    const { note, ...asked } = read(NewFlag, req.body)
    const comment = asked.kind === 'comment' ? await deps.on('comments').findOne({ _id: asked.targetId, deleted: { $ne: true }, removed: { $ne: true } }) : null
    const reportId = asked.kind === 'comment' ? comment?.reportId : asked.targetId
    if (!reportId || !(await deps.on('reports').countDocuments({ _id: reportId, ...visibleTo(who(res)) }))) throw refuse.missing()
    await spend(deps, 'flags', citizen._id)
    const flag = makeFlag({ ...asked, by: citizen._id, ...(note && { note }) }, deps.now())
    try {
      await deps.on('flags').insertOne(flag)
      publishFlag(deps, flag)
    } catch (error) {
      // Asking twice changes nothing, and is no mistake.
      if (!isTaken(error)) throw error
    }
    res.status(204).end()
  })
  .post('/appeals', async (req, res) => {
    const citizen = await needActive(deps, res)
    const { reportId, body } = read(NewAppeal, req.body)
    const problem = reasonProblem(body)
    if (problem) throw refuse.invalid(problem, { body: problem })
    const report = await deps.on('reports').findOne({ _id: reportId, ...visibleTo(who(res)) })
    if (!report) throw refuse.missing('This report')
    if (report.authorId !== citizen._id) throw refuse.forbidden('Only the person who reported it can ask for a second look.')
    const before = await deps.on('appeals').find({ reportId }).toArray()
    if (!mayAppeal(out(report), before.map(out), citizen._id, deps.now())) throw refuse.conflict('This decision cannot be looked at again.')
    const appeal: AppealDoc = { _id: randomUUID(), reportId, citizenId: citizen._id, body: body.trim(), at: deps.now(), state: 'open', refusalId: refusalOf(report)!.id }
    try {
      await deps.on('appeals').insertOne(appeal)
    } catch (error) {
      throw isTaken(error) ? refuse.conflict('You have already asked for a second look.') : error
    }
    deps.publish(room.moderators, { type: 'changed', what: 'platform' })
    const { state: _, refusalId: __, ...sent } = appeal
    res.status(201).json({ appeal: out(sent) })
  })
  .post('/staff-requests', async (req, res) => {
    const asked = read(NewRequest, req.body)
    const problems = staffRequestProblems(asked)
    if (Object.keys(problems).length) throw refuse.invalid('Something in your request is not right.', problems as Record<string, string>)
    if (!(await deps.on('departments').countDocuments({ _id: asked.departmentId }))) throw refuse.invalid('Choose your department.', { departmentId: 'Choose your department.' })
    await spend(deps, 'requests', visitorOf(req, deps))
    // The newest request for a number replaces the one that waits. It gets an id of its own, so nobody approves something other than what they read.
    await deps.together(async (session) => {
      await deps.on('staffRequests').deleteMany({ staffNo: asked.staffNo, state: 'open' }, { session })
      await deps.on('staffRequests').insertOne({ _id: randomUUID(), ...asked, at: deps.now(), state: 'open' }, { session })
    })
    deps.publish(room.moderators, { type: 'changed', what: 'platform' })
    res.status(204).end()
  })
