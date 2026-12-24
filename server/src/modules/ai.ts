import { Router } from 'express'
import { z } from 'zod'
import { forecastRisk } from '@/data/ai/forecast'
import { readReport } from '@/data/ai/reportReading'
import { samples } from '@/data/samples'
import { inKarachi } from '@/domain/geo'
import { PROOF_MAX } from '@/domain/operations'
import { BODY_MAX, bodyProblem, locationReady, MEDIA_MAX, PLACE_MAX, placeProblem, type ReportDraft } from '@/domain/reporting'
import type { Deps } from '../core/deps'
import { Refusal, refuse } from '../core/errors'
import { read, visitorOf } from '../core/http'
import { spend, type limits } from '../core/limits'
import { needActive, needAdmin, needOfficial, needStaff, who } from '../core/who'
import { categoriesOf, wholeCity } from './ai/city'
import { findingsOf } from './ai/findings'
import { canAsk } from './ai/gemini'
import { cityInsights, compareProof, risksOf } from './ai/readings'
import { PlanSent, routeAdvice } from './ai/route'
import { checkDraft } from './ai/triage'

const Id = z.string().min(1).max(100)
const Upload = z.strictObject({
  id: Id, source: z.literal('upload'), kind: z.literal('image'), fileKey: Id, alt: z.string().max(300),
  quality: z.strictObject({ dark: z.boolean(), blurry: z.boolean() }).optional(),
})
const Draft = z.strictObject({
  media: z.array(Upload).max(MEDIA_MAX),
  // A little room, so the rule below can say in plain words that it is too long.
  body: z.string().max(BODY_MAX * 4),
  position: z.tuple([z.number(), z.number()]).nullable(),
  area: z.string().max(100).nullable(),
  place: z.string().max(PLACE_MAX * 4),
})
const Words = z.strictObject({ body: z.string().max(BODY_MAX), area: z.string().max(100).nullish(), place: z.string().max(PLACE_MAX).default('') })
const Proof = z.strictObject({ reportId: Id, proof: z.array(Id).max(PROOF_MAX) })
const Span = z.strictObject({ from: z.number(), to: z.number() }).refine((s) => s.from < s.to)
const Figures = z.strictObject({ span: Span, before: Span, zoneId: Id.nullable() })

const FRESH = 15 * 60_000
/** The page's own examples. Every visitor asks about them, so they cost nobody a try. */
const examples = new Set(samples.map((s) => s.body))

/** Refuses a draft that no screen would send. */
async function checked(deps: Deps, sent: z.output<typeof Draft>): Promise<ReportDraft> {
  const problem = bodyProblem(sent.body)
  if (problem) throw refuse.invalid(problem, { body: problem })
  const where = placeProblem(sent.place)
  if (where) throw refuse.invalid(where, { place: where })
  if (!sent.position || !inKarachi(sent.position)) throw refuse.invalid('Choose a place in Karachi.', { position: 'Choose a place in Karachi.' })
  if (!locationReady(sent) || !(await deps.on('areas').findOne({ _id: sent.area! }))) throw refuse.invalid('Choose an area of Karachi.', { area: 'Choose one from the list.' })
  return sent
}

/** Whether someone has a try left. For the extras: without one they get the rules' answer and no refusal. */
const hasTry = (deps: Deps, limit: keyof typeof limits, person: string) =>
  spend(deps, limit, person).then(() => true, (error) => { if (error instanceof Refusal) return false; throw error })

/** B8. Triage, insights and route advice. */
export function aiRoutes(deps: Deps) {
  /** One answer for everybody. People who ask while it is being made wait for the same one. */
  let insights: { at: number; answer: ReturnType<typeof cityInsights> } | null = null
  const sharedInsights = () => {
    const now = deps.now()
    if (!insights || Math.abs(now - insights.at) >= FRESH) {
      const mine = { at: now, answer: cityInsights(deps) }
      insights = mine
      // A failure is not kept.
      mine.answer.catch(() => { if (insights === mine) insights = null })
    }
    return insights.answer
  }

  return Router()
    /** One line for each step while it happens, then one with the answer and the number it is kept under. */
    .post('/ai/triage', async (req, res) => {
      const { _id: citizenId } = await needActive(deps, res)
      const draft = await checked(deps, read(Draft, req.body))
      await spend(deps, 'aiChecks', citizenId)
      const left = new AbortController()
      res.on('close', () => left.abort())
      const say = (line: unknown) => {
        if (left.signal.aborted) return
        if (!res.headersSent) res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' })
        res.write(`${JSON.stringify(line)}\n`)
      }
      try {
        say(await checkDraft(deps, citizenId, draft, { signal: left.signal, onStage: (stage, triage) => say({ stage, triage }) }))
      } catch (error) {
        if (left.signal.aborted) return
        // Before the first line an ordinary refusal still fits. After it, the refusal is a line of its own.
        if (!res.headersSent) throw error
        deps.log({ level: 'error', request: res.locals.requestId, message: 'A check stopped halfway', error: (error as Error | null)?.name ?? 'unknown' })
        say({ code: 'broken', message: 'The check stopped before it was finished. Try again in a moment.' })
      }
      res.end()
    })
    /** The box on the public page. Whoever types there has not agreed to anything, so their words never go further than this. */
    .post('/ai/draft', async (req, res) => {
      const { body, area, place } = read(Words, req.body)
      if (!examples.has(body)) await spend(deps, 'aiGuests', visitorOf(req, deps))
      res.json({ triage: readReport({ draft: { media: [], body, area: area ?? null, place, position: null }, categories: await categoriesOf(deps), reports: [] }), source: 'rules' })
    })
    .get('/ai/insights', async (_req, res) => {
      res.json(await sharedInsights())
    })
    .post('/ai/route-reading', async (req, res) => {
      const person = who(res)
      const plan = read(PlanSent, req.body)
      res.json(await routeAdvice(deps, plan, async () => person.kind === 'citizen' && canAsk(deps) && hasTry(deps, 'aiGuests', `route:${person.citizenId}`)))
    })
    .post('/ai/evidence', async (req, res) => {
      const { staffId, departmentId } = needOfficial(res, 'evidence.upload')
      const { reportId, proof } = read(Proof, req.body)
      const report = await deps.on('reports').findOne({ _id: reportId, departmentId, visibility: 'public' })
      if (!report) throw refuse.missing('This report')
      // Out of tries is no reason to stop someone's work: they are told that a person will look.
      const mayLook = canAsk(deps) && (await hasTry(deps, 'aiChecks', `staff:${staffId}`))
      res.json(await compareProof(deps, report, proof, staffId, mayLook))
    })
    .get('/ai/forecast', async (_req, res) => {
      needStaff(res, 'city.analytics')
      const { districts, reports, signals } = await wholeCity(deps)
      res.json({ risks: forecastRisk(districts, reports, signals), source: 'rules' })
    })
    .post('/ai/findings', async (req, res) => {
      const { departmentId } = needOfficial(res, 'department.analytics')
      res.json({ findings: await findingsOf(deps, departmentId, read(Figures, req.body)), source: 'rules' })
    })
    /** For trying out other rules: what the AI made of the danger in every open report. */
    .get('/admin/risks', async (_req, res) => {
      needAdmin(res, 'platform.configure')
      res.json({ risks: await risksOf(deps) })
    })
}
