import { Router } from 'express'
import { z } from 'zod'
import { COMMUTE_NAME_MAX, commuteProblems, travelModes, tripProblem, type TravelMode, type Weekday } from '@/domain/commute'
import { distance } from '@/domain/geo'
import { isTaken, out } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { CommuteDoc, JourneyDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { inKarachi } from '../../core/geo'
import { read } from '../../core/http'
import { currentPlatform } from '../../core/platform'
import { needCitizen } from '../../core/who'

const DAY = 86_400_000
const MOST_COMMUTES = 20
const MOST_JOURNEYS = 2000

const Id = z.string().regex(/^[\w-]{1,64}$/)
const Mode = z.enum(travelModes as [TravelMode, ...TravelMode[]])
const words = z.string().trim().max(160)
const Place = z.strictObject({
  id: z.string().min(1).max(100), name: words.min(1), area: words, also: words.optional(),
  position: z.tuple([z.number(), z.number()]).refine(inKarachi, 'Choose a place in Karachi.'),
  kind: z.enum(['home', 'study', 'work', 'health', 'travel', 'shop', 'landmark', 'area', 'pin', 'me']),
})
const Commute = z.strictObject({
  name: z.string().trim().max(COMMUTE_NAME_MAX * 4), kind: z.enum(['work', 'study', 'home', 'other']), from: Place, to: Place, by: Mode,
  days: z.array(z.number().int().min(0).max(6)).max(7).transform((d) => [...new Set(d)] as Weekday[]), leaveAt: z.string().max(10),
  alerts: z.strictObject({ on: z.boolean(), delay: z.union([z.literal(10), z.literal(20), z.literal(30)]), water: z.boolean(), reports: z.boolean() }),
})
const minutes = z.number().min(0).max(24 * 60)
const Journey = z.strictObject({
  id: Id, commuteId: Id.optional(), from: Place, to: Place, by: Mode, startedAt: z.number().int(), minutes, expected: minutes, usualWay: minutes,
  km: z.number().min(0).max(500), via: z.array(words).max(20), avoided: z.array(words).max(20),
})

/** A shorter memory also counts for what was saved under a longer one. For the hourly clean-up. Returns how many went. */
export async function forgetOldJourneys(deps: Deps): Promise<number> {
  const { settings } = await currentPlatform(deps)
  return (await deps.on('journeys').deleteMany({ startedAt: { $lt: deps.now() - settings.journeyDays * DAY } })).deletedCount
}

/** Where someone goes and has been. Only ever theirs: no administrator has a way to read it. */
export const travelRoutes = (deps: Deps) => Router()
  .get('/me/commutes', async (_req, res) => {
    const { citizenId: ownerId } = needCitizen(res)
    const commutes = await deps.on('commutes').find({ ownerId }).sort({ createdAt: 1 }).toArray()
    res.json({ commutes: commutes.map(({ lastAlertAt: _, nextDueAt: __, ...c }) => out(c)) })
  })
  .put('/me/commutes/:id', async (req, res) => {
    const { citizenId: ownerId } = needCitizen(res)
    const _id = read(Id, req.params.id)
    const commute = read(Commute, req.body)
    const problems = commuteProblems(commute)
    if (Object.keys(problems).length) throw refuse.invalid('Something in this commute is not right.', problems)
    if (tripProblem(commute.from, commute.to, distance(commute.from.position, commute.to.position))) throw refuse.invalid('Those two places are too close together.')
    const table = deps.on('commutes')
    // Looked at afresh by the alerts, because the time or the way may be another one now.
    const change = { $set: { ...commute, nextDueAt: null } satisfies Partial<CommuteDoc> }
    const { matchedCount } = await table.updateOne({ _id, ownerId }, change)
    if (!matchedCount) {
      if (await table.countDocuments({ ownerId }) >= MOST_COMMUTES) throw refuse.conflict(`You can keep up to ${MOST_COMMUTES} commutes. Remove one first.`)
      try {
        await table.insertOne({ _id, ownerId, ...commute, createdAt: deps.now(), lastAlertAt: null, nextDueAt: null })
      } catch (error) {
        // Somebody else's, or the same one sent twice. Neither is worth explaining further.
        throw isTaken(error) ? refuse.missing('This commute') : error
      }
    }
    res.status(204).end()
  })
  .delete('/me/commutes/:id', async (req, res) => {
    const { citizenId: ownerId } = needCitizen(res)
    const { deletedCount } = await deps.on('commutes').deleteOne({ _id: req.params.id, ownerId })
    if (!deletedCount) throw refuse.missing('This commute')
    res.status(204).end()
  })

  .get('/me/journeys', async (_req, res) => {
    const { citizenId: ownerId } = needCitizen(res)
    const { settings } = await currentPlatform(deps)
    // The clean-up comes by now and then. Nobody sees what should be gone.
    const journeys = await deps.on('journeys').find({ ownerId, startedAt: { $gte: deps.now() - settings.journeyDays * DAY } }).sort({ startedAt: -1 }).limit(MOST_JOURNEYS).toArray()
    res.json({ journeys: journeys.map(({ expiresAt: _, ...j }) => out(j)) })
  })
  .post('/me/journeys', async (req, res) => {
    const { citizenId: ownerId } = needCitizen(res)
    const { id, ...journey } = read(Journey, req.body)
    const [now, { settings }] = [deps.now(), await currentPlatform(deps)]
    const expiresAt = new Date(journey.startedAt + settings.journeyDays * DAY)
    if (journey.startedAt > now + DAY / 24 || expiresAt.getTime() <= now) throw refuse.invalid('That journey is not from a time we keep.')
    if (await deps.on('journeys').countDocuments({ ownerId }) >= MOST_JOURNEYS) throw refuse.conflict('Your journey history is full. Clear it to go on.')
    const made: JourneyDoc = { _id: id, ownerId, ...journey, expiresAt }
    try {
      await deps.on('journeys').insertOne(made)
    } catch (error) {
      // Sent twice is saved once.
      if (!isTaken(error) || !(await deps.on('journeys').countDocuments({ _id: id, ownerId }))) throw isTaken(error) ? refuse.conflict() : error
    }
    res.status(204).end()
  })
  .delete('/me/journeys', async (_req, res) => {
    const { citizenId: ownerId } = needCitizen(res)
    await deps.on('journeys').deleteMany({ ownerId })
    res.status(204).end()
  })
