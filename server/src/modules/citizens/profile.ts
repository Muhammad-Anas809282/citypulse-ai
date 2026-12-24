import { Router } from 'express'
import { z } from 'zod'
import { BIO_LIMIT, emptyEngagement, nameProblem, privateDetailIn } from '@/domain/community'
import { isSuspended } from '@/domain/platform'
import type { CategoryId, Engagement } from '@/domain/types'
import { unlock } from '../../core/crypto'
import { out } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { EngagementDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { read } from '../../core/http'
import { cutOff, endSession, needCitizen, who } from '../../core/who'

/** How many notifications a browser gets. Older ones are still in the export. */
const MOST_NEWS = 200
const listOf = { confirm: 'confirmed', save: 'saved', follow: 'followed', helpful: 'helpful' } as const satisfies Record<EngagementDoc['action'], keyof Engagement>

const Changes = z.strictObject({
  name: z.string().trim().max(200), bio: z.string().trim().max(BIO_LIMIT, `Use ${BIO_LIMIT} characters or fewer.`),
  homeArea: z.string().max(80).nullable(), followedAreas: z.array(z.string().max(80)).max(100), interests: z.array(z.string().max(40)).max(50),
  hideName: z.boolean(), alerts: z.strictObject({ replies: z.boolean(), statusChanges: z.boolean(), areaAlerts: z.boolean() }), onboarded: z.literal(true),
}).partial()
const Marks = z.strictObject({ ids: z.array(z.string().max(100)).min(1).max(500), read: z.boolean() })

const lists = (rows: EngagementDoc[]): Engagement => {
  const mine: Engagement = { confirmed: [], saved: [], followed: [], helpful: [] }
  for (const row of rows) mine[listOf[row.action]].push(row.targetId)
  return mine
}

/** Someone's own side of the platform: who they are, what they did, and leaving with or without it. */
export const profileRoutes = (deps: Deps) => Router()
  .get('/me/community', async (_req, res) => {
    const person = who(res)
    const citizen = person.kind === 'citizen' ? await deps.on('citizens').findOne({ _id: person.citizenId }) : null
    if (!citizen) return void res.json({ citizen: null, engagement: emptyEngagement, notifications: [] })
    const [done, news] = await Promise.all([
      deps.on('engagements').find({ citizenId: citizen._id }).sort({ at: -1 }).toArray(),
      deps.on('notifications').find({ recipientId: citizen._id }).sort({ createdAt: -1 }).limit(MOST_NEWS).toArray(),
    ])
    res.json({ citizen: out(citizen), engagement: lists(done), notifications: news.map(out) })
  })
  .get('/me/appeals', async (_req, res) => {
    const { citizenId } = needCitizen(res)
    res.json({ appeals: (await deps.on('appeals').find({ citizenId }, { projection: { state: 0, refusalId: 0 } }).toArray()).map(out) })
  })
  .patch('/me', async (req, res) => {
    const { citizenId } = needCitizen(res)
    const changes = read(Changes, req.body)
    if (!Object.keys(changes).length) throw refuse.invalid('There is nothing to change.')
    const fields: Record<string, string> = {}
    const problem = changes.name === undefined ? null : nameProblem(changes.name)
    if (problem) fields.name = problem
    const detail = privateDetailIn(changes.bio ?? '')
    if (detail) fields.bio = `Remove the ${detail}. Your profile is public.`
    const places = [...new Set([...(changes.followedAreas ?? []), ...(changes.homeArea ? [changes.homeArea] : [])])]
    if (places.length && await deps.on('areas').countDocuments({ _id: { $in: places } }) !== places.length) fields.homeArea = 'Choose areas from the list.'
    const interests = [...new Set(changes.interests ?? [])] as CategoryId[]
    if (interests.length && await deps.on('categories').countDocuments({ _id: { $in: interests } }) !== interests.length) fields.interests = 'Choose problems from the list.'
    const [first] = Object.values(fields)
    if (first) throw refuse.invalid(first, fields)

    const before = await deps.on('citizens').findOne({ _id: citizenId })
    if (!before) throw refuse.signIn()
    // Someone who is paused may still hide their name or stop alerts, but not write in public.
    if (isSuspended(before, deps.now()) && (changes.name !== undefined || changes.bio !== undefined)) throw refuse.forbidden('Your account is paused, so your public profile cannot change.')
    const after = await deps.on('citizens').findOneAndUpdate({ _id: citizenId }, { $set: { ...changes, ...(changes.interests && { interests }), ...(changes.followedAreas && { followedAreas: [...new Set(changes.followedAreas)] }) } as object }, { returnDocument: 'after' })
    res.json({ citizen: out(after!) })
  })
  .post('/me/notifications/read', async (req, res) => {
    const { citizenId } = needCitizen(res)
    const marks = read(Marks, req.body)
    // Ids of somebody else's are simply not found.
    await deps.on('notifications').updateMany({ _id: { $in: marks.ids }, recipientId: citizenId }, { $set: { read: marks.read } })
    res.status(204).end()
  })

  /** Everything kept about the person, to take along. */
  .get('/me/export', async (_req, res) => {
    const { citizenId } = needCitizen(res)
    const mine = { citizenId }
    const [citizen, contacts, reports, comments, done, notifications, commutes, journeys, appeals, flags, uploads] = await Promise.all([
      deps.on('citizens').findOne({ _id: citizenId }),
      deps.on('identities').find(mine).toArray(),
      deps.on('reports').find({ authorId: citizenId }, { projection: { version: 0, risk: 0, visibility: 0, location: 0 } }).toArray(),
      deps.on('comments').find({ authorId: citizenId, official: { $ne: true } }).toArray(),
      deps.on('engagements').find(mine).toArray(),
      deps.on('notifications').find({ recipientId: citizenId }).toArray(),
      deps.on('commutes').find({ ownerId: citizenId }).toArray(),
      deps.on('journeys').find({ ownerId: citizenId }).toArray(),
      deps.on('appeals').find(mine).toArray(),
      deps.on('flags').find({ by: citizenId }, { projection: { decision: 0 } }).toArray(),
      deps.on('media').find({ ownerId: citizenId, ownerKind: 'citizen' }, { projection: { ownerId: 0, ownerKind: 0 } }).toArray(),
    ])
    if (!citizen) throw refuse.signIn()
    res.attachment('citypulse-my-data.json').json({
      madeAt: deps.now(), profile: out(citizen), contacts: contacts.map(({ kind, value, at }) => ({ kind, value: unlock(deps.config.APP_SECRET, 'contact', value), at })),
      reports: reports.map(out), comments: comments.map(out), activity: lists(done), notifications: notifications.map(out),
      commutes: commutes.map(out), journeys: journeys.map(out), appeals: appeals.map(out), flags: flags.map(out), photos: uploads.map(out),
    })
  })
  /** For good. What was said in public stays, by a former member. Everything that leads back to the person goes. */
  .delete('/me', async (_req, res) => {
    const { citizenId } = needCitizen(res)
    await deps.together(async (session) => {
      const mine = { citizenId }
      const followed = await deps.on('engagements').find({ ...mine, action: 'follow' }, { session, projection: { targetId: 1 } }).toArray()
      // They no longer follow anything. What they confirmed, they did see, so that count stands.
      await deps.on('reports').updateMany({ _id: { $in: followed.map((f) => f.targetId) }, followerCount: { $gt: 0 } }, { $inc: { followerCount: -1 } }, { session })
      await deps.on('engagements').deleteMany(mine, { session })
      await deps.on('identities').deleteMany(mine, { session })
      await deps.on('sessions').deleteMany({ kind: 'citizen', subjectId: citizenId }, { session })
      await deps.on('notifications').deleteMany({ recipientId: citizenId }, { session })
      await deps.on('commutes').deleteMany({ ownerId: citizenId }, { session })
      await deps.on('journeys').deleteMany({ ownerId: citizenId }, { session })
      await deps.on('pushSubscriptions').deleteMany(mine, { session })
      await deps.on('citizens').deleteOne({ _id: citizenId }, { session })
    })
    await endSession(deps, res)
    cutOff(deps, 'citizen', citizenId)
    res.status(204).end()
  })
