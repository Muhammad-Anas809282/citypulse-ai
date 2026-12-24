import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { districtAt } from '@/domain/city'
import { commentProblem, isHeld, mayAnswer } from '@/domain/community'
import type { LatLng } from '@/domain/geo'
import { askWhenUnsure, bodyProblem, composeReport, locationReady, MEDIA_MAX, placeProblem, titleProblem } from '@/domain/reporting'
import { severityOrder } from '@/domain/report'
import type { MediaAsset, StatusEvent } from '@/domain/types'
import { out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import type { DistrictDoc, ReportDoc } from '../../core/docs'
import { refuse, Refusal } from '../../core/errors'
import { inKarachi, toPoint } from '../../core/geo'
import { onceOnly, read } from '../../core/http'
import { spend } from '../../core/limits'
import { currentPlatform } from '../../core/platform'
import { reportView, visibleTo } from '../../core/views'
import { needActive, who } from '../../core/who'
import { readRiskOf, triageById } from '../ai/index'
import { claimMedia } from '../media/claim'
import { afterwards, makeFlag, publishFlag, publishReport, tellAuthor } from './publish'

const Id = z.string().min(1).max(100)
const Upload = z.strictObject({
  id: Id, source: z.literal('upload'), kind: z.literal('image'), fileKey: Id, alt: z.string().max(300),
  quality: z.strictObject({ dark: z.boolean(), blurry: z.boolean() }).optional(),
})
const NewReport = z.strictObject({
  triageId: Id,
  choices: z.strictObject({ title: z.string().max(500), category: Id, severity: z.enum(severityOrder as ['low', 'moderate', 'high', 'critical']), departmentId: Id }),
  media: z.array(Upload).max(MEDIA_MAX),
})
/** The browser names the step, so the live copy is known when it comes back. */
const Answer = z.strictObject({ id: z.uuid(), fixed: z.boolean(), note: z.string().trim().max(1000).optional() })

/** The draft changed, or the reading of it is gone. The website reads it again and the person sends it once more. */
const readAgain = () => new Refusal(409, 'check_again', 'Your report has to be checked once more before it can be sent.')

/** The database looks first. A point just outside every border still goes to the nearest district. */
async function districtOf(deps: Deps, position: LatLng) {
  const inside = await deps.on('districts').findOne({ border: { $geoIntersects: { $geometry: toPoint(position) } } }, { projection: { _id: 1 } })
  if (inside) return inside._id
  const all = await deps.on('districts').find({}, { projection: { border: 0 } }).toArray()
  return districtAt(position, all.map((d) => out(d as DistrictDoc)))?.id ?? null
}

/** `KHI-2045`. The counter holds the last number used. A new city starts where the demo's own reports would. */
async function nextNumber(deps: Deps, session: Parameters<typeof claimMedia>[1]) {
  const row = await deps.on('counters').findOneAndUpdate({ _id: 'reports' }, [{ $set: { next: { $add: [{ $ifNull: ['$next', 2044] }, 1] } } }], { session, upsert: true, returnDocument: 'after' })
  return `KHI-${row!.next}`
}

/** The AI has read it and it is public, so it moves on. Asks for the danger first, because departments sort by it. */
async function review(deps: Deps, reportId: string): Promise<void> {
  await readRiskOf(deps, reportId)
  const event: StatusEvent = { id: randomUUID(), status: 'under_review', at: deps.now(), by: 'ai', note: 'No private details, and enough information to act on.' }
  const moved = await deps.on('reports').findOneAndUpdate({ _id: reportId, status: 'submitted', visibility: 'public' }, { $set: { status: event.status }, $push: { history: event }, $inc: { version: 1 } })
  if (moved) deps.publish(room.everyone, { type: 'status', reportId, event })
}
/** A server that stopped at the wrong moment leaves a report waiting for the AI. The next one to arrive takes it along. */
async function reviewStragglers(deps: Deps) {
  const waiting = await deps.on('reports').find({ visibility: 'public', status: 'submitted', triage: { $exists: true }, createdAt: { $lt: deps.now() - 2 * 60_000 } }, { projection: { _id: 1 } }).limit(5).toArray()
  for (const { _id } of waiting) await review(deps, _id)
}

/** Sending a report, and saying whether the repair worked. */
export const reportRoutes = (deps: Deps) => Router()
  .post('/reports', async (req, res) => {
    const citizen = await needActive(deps, res)
    await onceOnly(deps)(req, res, async () => {
      const sent = read(NewReport, req.body)
      const { settings } = await currentPlatform(deps)
      if (!settings.newReports) throw refuse.forbidden('New reports are switched off for now. Yours is still saved on your device.')

      const reading = await triageById(deps, citizen._id, sent.triageId)
      if (!reading) throw readAgain()
      const { draft, triage } = reading
      if (triage.moderation.verdict === 'blocked') throw refuse.invalid(`This cannot be published yet. ${triage.moderation.checks.filter((c) => !c.ok).map((c) => c.text).join('. ')}.`)
      // Photos the AI was never shown would go round the check.
      const shown = new Set(draft.media.flatMap((m) => (m.source === 'upload' ? m.fileKey : [])))
      if (sent.media.some((m) => !shown.has(m.fileKey))) throw readAgain()

      if (!draft.position || !draft.area) throw refuse.invalid('A report needs a location.', { position: 'Show us where it is.' })
      if (!inKarachi(draft.position)) throw refuse.invalid('That place is outside Karachi.', { position: 'Choose a place in Karachi.' })
      const problem = bodyProblem(draft.body) ?? placeProblem(draft.place) ?? titleProblem(sent.choices.title)
      if (problem) throw refuse.invalid(problem)
      if (!locationReady(draft)) throw refuse.invalid('The landmark is far from the pin. Check the place again.')
      const [categories, department, area] = await Promise.all([
        deps.on('categories').find().toArray(),
        deps.on('departments').findOne({ _id: sent.choices.departmentId }),
        deps.on('areas').findOne({ _id: draft.area }),
      ])
      const category = categories.find((c) => c._id === sent.choices.category)
      if (!category || !department || !area) throw refuse.invalid('Choose the problem, its department and the area from the lists.')

      await spend(deps, 'reportsPerHour', citizen._id)
      await spend(deps, 'reportsPerDay', citizen._id)

      const now = deps.now()
      const districtId = await districtOf(deps, draft.position)
      const doc = await deps.together(async (session, later) => {
        const _id = await nextNumber(deps, session)
        const media: MediaAsset[] = sent.media.length ? await claimMedia(deps, session, { id: citizen._id, kind: 'citizen' }, sent.media, _id, MEDIA_MAX) : []
        const composed = askWhenUnsure(composeReport({ ...draft, media }, { ...sent.choices, category: category._id }, triage, categories.map(out), citizen._id, now), settings.sure)
        const held = isHeld(composed)
        const made: ReportDoc = { _id, ...composed, location: toPoint(composed.position), districtId, visibility: held ? 'held' : 'public', version: 1 }
        await deps.on('reports').insertOne(made, { session })
        await deps.on('engagements').insertOne({ _id: randomUUID(), citizenId: citizen._id, action: 'follow', targetId: _id, at: now }, { session })
        if (!held) {
          await publishReport(deps, later, made)
          return made
        }
        const flag = makeFlag({ kind: 'report', targetId: _id, by: 'ai', reason: composed.triage?.category ? 'unsure' : 'unclear', confidence: composed.triage?.confidence }, now)
        await deps.on('flags').insertOne(flag, { session })
        later(() => {
          tellAuthor(deps, made, citizen)
          // Moderators need the report as well as the flag. They see a hidden author as everyone else does.
          deps.publish(room.moderators, { type: 'report', report: reportView(deps, made, { kind: 'guest' }, citizen), people: [] })
          publishFlag(deps, flag)
        })
        return made
      })
      if (doc.visibility === 'public') afterwards(deps, `the review of ${doc._id}`, async () => { await review(deps, doc._id); await reviewStragglers(deps) })
      return { status: 201, body: { report: reportView(deps, doc, who(res), citizen) } }
    })
  })

  .post('/reports/:id/answer', async (req, res) => {
    const citizen = await needActive(deps, res)
    const { id, fixed, note } = read(Answer, req.body)
    const problem = note && commentProblem(note)
    if (problem) throw refuse.invalid(problem, { note: problem })
    if (!fixed && !note) throw refuse.invalid('Say what is still wrong, so the crew knows what to bring.', { note: 'Say what is still wrong.' })
    const before = await deps.on('reports').findOne({ _id: req.params.id, ...visibleTo(who(res)) })
    if (!before) throw refuse.missing('This report')
    if (!mayAnswer(before, citizen._id)) throw before.authorId === citizen._id ? refuse.conflict('This report is not waiting for your answer any more.') : refuse.forbidden('Only the person who reported it can say whether it is fixed.')
    const event: StatusEvent = { id, status: fixed ? 'confirmed' : 'assigned', at: deps.now(), by: 'citizen', ...(note && { note }) }
    const after = await deps.on('reports').findOneAndUpdate({ _id: before._id, version: before.version, status: before.status, 'history.id': { $ne: id } }, { $set: { status: event.status }, $push: { history: event }, $inc: { version: 1 } }, { returnDocument: 'after' })
    if (!after) throw refuse.conflict()
    // The department hears it here too: staff are in the public room like everyone else.
    deps.publish(room.everyone, { type: 'status', reportId: after._id, event })
    res.json({ report: reportView(deps, after, who(res), citizen) })
  })
