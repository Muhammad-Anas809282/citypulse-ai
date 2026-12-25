import { Router } from 'express'
import type { Filter } from 'mongodb'
import { z } from 'zod'
import type { AuditEntry } from '@/domain/audit'
import { zoneFor, type Zone } from '@/domain/city'
import { runOf, type ModelRun } from '@/domain/intelligence'
import type { Officer, Official, WorkOrder } from '@/domain/operations'
import { DAY, recordOf, type JobRecord } from '@/domain/performance'
import { standingOf, type Appeal, type PlatformHealth, type StaffRequest } from '@/domain/platform'
import { disputeReasons } from '@/domain/report'
import type { Comment, Flag, Report } from '@/domain/types'
import { brokenAt } from '../../core/audit'
import type { Deps } from '../../core/deps'
import type { AppealDoc, AuditDoc, CitizenDoc, FlagDoc, ReportDoc, StaffRequestDoc } from '../../core/docs'
import { read } from '../../core/http'
import { currentPlatform } from '../../core/platform'
import { aliasOf, personIn, withAuthors } from '../../core/views'
import { may, needAdmin, type StaffWho } from '../../core/who'
import { dayOf } from '../ai/budget'
import { canAsk } from '../ai/gemini'
import { vapidOf } from '../jobs/push'
import { reportsFor } from '../reading/feed'

/** What administrators read. Each view names what it sends, and each list goes only to those with the power for it. */

/** Decided things are kept for looking back. The newest are enough for a screen. */
const PAST = 300
/** The performance screens look back twelve weeks. */
const HISTORY = 84 * DAY

const flagView = ({ _id, kind, targetId, by, reason, note, words, confidence, at, decision }: FlagDoc): Flag => ({ id: _id, kind, targetId, by, reason, note, words, confidence, at, decision })
const appealView = ({ _id, reportId, citizenId, body, at, decision }: AppealDoc): Appeal => ({ id: _id, reportId, citizenId, body, at, decision })
const requestView = ({ _id, name, staffNo, email, title, departmentId, at, decision }: StaffRequestDoc): StaffRequest => ({ id: _id, name, staffNo, email, title, departmentId, at, decision })
const auditView = ({ _id, at, actor, area, action, target, note, changes, seal }: AuditDoc): AuditEntry => ({ id: _id, at, actor, area, action, target, note, changes, seal })

/** Everything that waits, and the newest of what was decided. */
const waitingAndPast = async <T extends FlagDoc | AppealDoc | StaffRequestDoc>(deps: Deps, name: 'flags' | 'appeals' | 'staffRequests'): Promise<T[]> => {
  const from = deps.on(name)
  const [open, past] = await Promise.all([from.find({ state: 'open' }).sort({ at: 1 }).toArray(), from.find({ state: 'decided' }).sort({ 'decision.at': -1 }).limit(PAST).toArray()])
  return [...open, ...past] as unknown as T[]
}

/** Flags and appeals name citizens. A moderator who does not manage people gets the stand-in that the report shows. */
async function cases(deps: Deps, viewer: StaffWho): Promise<{ flags: Flag[]; appeals: Appeal[] }> {
  const [flags, appeals] = await Promise.all([waitingAndPast<FlagDoc>(deps, 'flags'), waitingAndPast<AppealDoc>(deps, 'appeals')])
  const comments = new Map((await deps.on('comments').find({ _id: { $in: flags.filter((f) => f.kind === 'comment').map((f) => f.targetId) } }, { projection: { reportId: 1 } }).toArray()).map((c) => [c._id, c.reportId]))
  const people = new Map((await deps.on('citizens').find({ _id: { $in: [...new Set([...flags.map((f) => f.by), ...appeals.map((a) => a.citizenId)])] } }, { projection: { hideName: 1 } }).toArray()).map((c) => [c._id, c]))
  // Somebody who left counts as hidden.
  const alias = (id: string, reportId: string) => aliasOf(deps, people.get(id) ?? { _id: id, hideName: true }, viewer, reportId)
  return {
    flags: flags.map((f) => ({ ...flagView(f), by: f.by === 'ai' ? 'ai' : alias(f.by, comments.get(f.targetId) ?? f.targetId) })),
    appeals: appeals.map((a) => ({ ...appealView(a), citizenId: alias(a.citizenId, a.reportId) })),
  }
}

/* ---------- Pages ---------- */

const Page = { cursor: z.string().max(200).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }
const AuditQuery = z.strictObject({
  area: z.enum(['moderation', 'people', 'departments', 'platform', 'work']).optional(),
  actor: z.string().max(100).optional(),
  days: z.coerce.number().int().min(1).max(3650).optional(),
  words: z.string().max(100).default(''),
  cursor: z.coerce.number().int().min(1).optional(),
  limit: Page.limit,
})
const CitizensQuery = z.strictObject({ q: z.string().max(80).default(''), area: z.string().max(60).optional(), show: z.enum(['all', 'look', 'paused']).default('all'), ...Page })

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).slice(0, 6).map((w) => ({ $regex: w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }))

/** The same questions as `filterAudit`, asked of the whole log. */
function auditFilter(deps: Deps, { area, actor, days, words, cursor }: z.output<typeof AuditQuery>): Filter<AuditDoc> {
  return {
    ...(area && { area }), ...(actor && { actor }), ...(cursor && { number: { $lt: cursor } }), ...(days && { at: { $gte: deps.now() - days * DAY } }),
    ...(words.trim() && { $and: wordsIn(words).map((w) => ({ $or: ['actor', 'action', 'target.id', 'target.label', 'note'].map((field) => ({ [field]: w })) })) }),
  } as Filter<AuditDoc>
}

/** People with something turned down, or something that waits for a moderator. */
async function worthALook(deps: Deps): Promise<string[]> {
  const flags = await deps.on('flags').find({ state: 'open' }, { projection: { kind: 1, targetId: 1 } }).toArray()
  const about = (kind: Flag['kind']) => flags.filter((f) => f.kind === kind).map((f) => f.targetId)
  const [reports, comments] = await Promise.all([
    deps.on('reports').distinct('authorId', { $or: [{ status: 'rejected' }, { visibility: 'held' }, { _id: { $in: about('report') } }] }),
    deps.on('comments').distinct('authorId', { official: { $ne: true }, $or: [{ removed: true }, { _id: { $in: about('comment') } }] }),
  ])
  return [...new Set([...reports, ...comments])]
}

async function citizensPage(deps: Deps, viewer: StaffWho, { q, area, show, cursor, limit }: z.output<typeof CitizensQuery>) {
  const now = deps.now()
  const look = await worthALook(deps)
  const showing: Record<typeof show, Filter<CitizenDoc>> = {
    all: {},
    look: { _id: { $in: look } },
    paused: { $or: [{ 'suspension.until': { $gt: now } }, { suspension: { $exists: true }, 'suspension.until': null }] },
  }
  const and: Filter<CitizenDoc>[] = [
    // A name that is hidden cannot be found either, or guessing letters would give it away.
    ...wordsIn(q).map((w) => ({ $or: [{ hideName: { $ne: true }, name: w }, { homeArea: w }] })),
    ...(area ? [{ homeArea: area }] : []),
    showing[show],
  ]
  const [found, total, all, looked, paused] = await Promise.all([
    deps.on('citizens').find({ $and: [...and, ...(cursor ? [{ _id: { $gt: cursor } }] : [])] }).sort({ _id: 1 }).limit(limit + 1).toArray(),
    deps.on('citizens').countDocuments({ $and: and }),
    // Of everyone, whatever is searched for, as the screen counts them.
    ...(['all', 'look', 'paused'] as const).map((s) => deps.on('citizens').countDocuments(showing[s])),
  ])
  const page = found.slice(0, limit)
  const ids = page.map((c) => c._id)
  const [reports, comments, confirms] = await Promise.all([
    deps.on('reports').find({ authorId: { $in: ids } }, { projection: { authorId: 1, status: 1, history: 1, createdAt: 1 } }).toArray(),
    deps.on('comments').find({ authorId: { $in: ids } }, { projection: { authorId: 1, official: 1, deleted: 1, removed: 1, createdAt: 1 } }).toArray(),
    deps.on('engagements').find({ citizenId: { $in: ids }, action: 'confirm' }, { projection: { citizenId: 1, targetId: 1 } }).toArray(),
  ])
  return {
    total,
    counts: { all, look: looked, paused },
    next: found.length > limit ? ids.at(-1)! : null,
    citizens: page.map((c) => {
      const citizen = personIn(deps, c, viewer, '')
      const standing = standingOf({ ...citizen, joinedAt: c.joinedAt }, { reports: reports as unknown as Report[], comments: comments as unknown as Comment[], confirmed: confirms.filter((e) => e.citizenId === c._id).map((e) => e.targetId) })
      return { citizen, standing }
    }),
  }
}

/** Every department's jobs of the past twelve weeks. */
async function cityHistory(deps: Deps): Promise<JobRecord[]> {
  const [reports, orders, zones] = await Promise.all([
    deps.on('reports').find({ visibility: 'public', createdAt: { $gte: deps.now() - HISTORY } }, { projection: { departmentId: 1, districtId: 1, category: 1, severity: 1, status: 1, history: 1, createdAt: 1 } }).sort({ createdAt: 1 }).toArray(),
    deps.on('workOrders').find({}, { projection: { reportId: 1, departmentId: 1, officerId: 1 } }).toArray(),
    deps.on('zones').find().toArray(),
  ])
  const orderOf = new Map(orders.map((o) => [`${o.reportId}|${o.departmentId}`, o]))
  const offices = zones.map(({ _id, ...z }): Zone => ({ id: _id, ...z }))
  return reports.map((r) => recordOf(
    { ...r, id: r._id } as unknown as Report,
    orderOf.get(`${r._id}|${r.departmentId}`) as unknown as Parameters<typeof recordOf>[1],
    (r.districtId && zoneFor(offices, r.departmentId, r.districtId)?.id) ?? '', disputeReasons, r.districtId ?? undefined,
  ))
}

async function cityDesk(deps: Deps) {
  const [officers, orders, read] = await Promise.all([
    deps.on('officers').find().toArray(),
    deps.on('workOrders').find({}, { projection: { reportId: 1, departmentId: 1, officerId: 1, plannedFor: 1, createdAt: 1, done: 1 } }).toArray(),
    deps.on('reports').find({ visibility: 'public', risk: { $exists: true } }, { projection: { risk: 1 } }).toArray(),
  ])
  return {
    officers: officers.map(({ _id, name, post, departmentId, zoneId, skills, capacity, onShift, at }): Officer => ({ id: _id, name, post, departmentId, zoneId, skills, capacity, onShift, at })),
    // What a department writes to its own crews stays with the department.
    orders: Object.fromEntries(orders.map(({ _id, reportId, departmentId, officerId, plannedFor, createdAt, done }): [string, WorkOrder] => [reportId, { id: _id, reportId, departmentId, officerId, plannedFor, createdAt, done, instructions: '', log: [] }])),
    seen: {},
    risks: Object.fromEntries(read.map(({ _id, risk }) => [_id, { danger: risk!.danger, dangerReasons: risk!.dangerReasons, outlook: risk!.outlook, outlookReason: risk!.outlookReason }])),
  }
}

/** What the AI said, beside what people decided. Reports answer for themselves, because people go on correcting them. Older answers come from its own log. */
async function modelRuns(deps: Deps): Promise<ModelRun[]> {
  const [reports, logged] = await Promise.all([
    deps.on('reports').find({ visibility: { $ne: 'held' }, triage: { $exists: true } }, { projection: { category: 1, severity: 1, departmentId: 1, status: 1, history: 1, createdAt: 1, triage: 1 } }).toArray(),
    deps.on('modelRuns').find({ task: 'triage', final: { $exists: true } }).sort({ at: -1 }).limit(5000).toArray(),
  ])
  const own = reports.flatMap((r: Partial<ReportDoc>) => runOf({ ...r, id: r._id } as unknown as Report) ?? [])
  const known = new Set(own.map((r) => r.id))
  return [
    // A draft that nobody sent has no answer from people to compare with.
    ...logged.filter((r) => r.final && !known.has(r._id) && !known.has((r as { reportId?: string }).reportId ?? '')).map(({ _id, at, category, confidence, severity, departmentId, verdict, final, refused }): ModelRun => ({ id: _id, at, category, confidence, severity, departmentId, verdict, final, refused })),
    ...own,
  ].sort((a, b) => a.at - b.at)
}

export const readRoutes = (deps: Deps) =>
  Router()
    .get('/admin/platform', async (_req, res) => {
      // Every administrator may open the office. What is in it depends on their powers.
      const admin = needAdmin(res, 'feed.view')
      const [people, moderation, platform] = [may(admin, 'people.manage'), may(admin, 'moderation.review'), may(admin, 'platform.configure')]
      const [{ version, rules, settings }, zones, counter, { flags, appeals }, requests, gone, audit] = await Promise.all([
        currentPlatform(deps),
        deps.on('zones').find().toArray(),
        deps.on('counters').findOne({ _id: 'zones' }),
        moderation ? cases(deps, admin) : { flags: [], appeals: [] },
        people ? waitingAndPast<StaffRequestDoc>(deps, 'staffRequests') : [],
        people ? deps.on('staff').find({ role: 'official', revokedAt: { $ne: null } }).toArray() : [],
        platform ? deps.on('auditLog').find().sort({ number: -1 }).limit(PAST).toArray() : [],
      ])
      res.json({
        flags, appeals,
        requests: requests.map(requestView),
        // The directory lists whoever may sign in. These once could, so the office can give it back.
        staff: gone.map((s): Official => ({ id: s._id, staffNo: s.staffNo, name: s.name, title: s.title, departmentId: s.departmentId ?? '', zoneId: s.zoneId ?? '' })),
        revoked: gone.map((s) => s._id),
        // The directory already has every department as it is now, and who owns which problem.
        departments: [], owners: {},
        zones: zones.map(({ _id, departmentId, name, districts }): Zone => ({ id: _id, departmentId, name, districts })),
        rules, settings,
        audit: audit.reverse().map(auditView),
        version, zonesVersion: counter?.next ?? 0,
      })
    })
    .get('/admin/audit', async (req, res) => {
      needAdmin(res, 'platform.configure')
      const query = read(AuditQuery, req.query)
      const found = await deps.on('auditLog').find(auditFilter(deps, query)).sort({ number: -1 }).limit(query.limit + 1).toArray()
      const page = found.slice(0, query.limit)
      res.json({ entries: page.map(auditView), next: found.length > query.limit ? page.at(-1)!.number : null })
    })
    .get('/admin/audit/check', async (_req, res) => {
      needAdmin(res, 'platform.configure')
      const number = await brokenAt(deps)
      const entry = number === null ? null : await deps.on('auditLog').findOne({ number })
      res.json({ whole: number === null, brokenAt: number, entry: entry && auditView(entry), count: await deps.on('auditLog').countDocuments() })
    })
    .get('/admin/roster', async (_req, res) => {
      needAdmin(res, 'people.manage')
      res.json({ roster: (await deps.on('roster').find().sort({ departmentId: 1, staffNo: 1 }).toArray()).map(({ staffNo, name, departmentId }) => ({ staffNo, name, departmentId })) })
    })
    .get('/admin/model-runs', async (_req, res) => {
      needAdmin(res, 'city.analytics')
      res.json({ runs: await modelRuns(deps) })
    })
    .get('/admin/history', async (_req, res) => {
      needAdmin(res, 'city.analytics')
      res.json(await cityHistory(deps))
    })
    /** Every department's crews and jobs, in the shape of a desk. The office cannot open without them. */
    .get('/admin/operations', async (_req, res) => {
      needAdmin(res, 'feed.view')
      res.json(await cityDesk(deps))
    })
    .get('/admin/citizens', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      res.json(await citizensPage(deps, admin, read(CitizensQuery, req.query)))
    })
    /** The newest reports of one person, as far as this administrator may see them. */
    .get('/admin/citizens/:id/reports', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      const docs = await reportsFor(deps, admin, { authorId: req.params.id }).sort({ createdAt: -1, _id: -1 }).limit(5).toArray()
      res.json({ reports: (await withAuthors(deps, docs, admin)).reports })
    })
    /** What the server runs on, without a single address or key. */
    .get('/admin/health', async (_req, res) => {
      needAdmin(res, 'feed.view')
      const from = performance.now()
      const alive = await deps.db.command({ ping: 1 }).then(() => true, () => false)
      const answer: PlatformHealth = {
        database: alive ? { ok: true, ms: Math.round(performance.now() - from) } : { ok: false, ms: 0 },
        entries: await deps.on('auditLog').estimatedDocumentCount(),
        ai: { model: canAsk(deps), spent: (await deps.on('aiSpend').findOne({ _id: dayOf(deps.now()) }))?.dollars ?? 0, budget: deps.config.AI_DAILY_BUDGET },
        mail: deps.config.CODES === 'screen' ? 'screen' : deps.config.RESEND_API_KEY ? 'sent' : 'none',
        photos: deps.config.R2_BUCKET ? 'cloud' : 'disk',
        push: vapidOf(deps.config) !== null,
      }
      res.json(answer)
    })
