import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { isTaken } from '../core/db'
import type { Deps } from '../core/deps'
import { refuse } from '../core/errors'
import { read } from '../core/http'
import { needActive, needCitizen } from '../core/who'
import { MOST_DEVICES, pushAddress, vapidOf } from './jobs/push'

const address = z.string().max(1000)
/** A key as browsers give it, of exactly the size the encryption needs. Anything else would fail at every send. */
const key = (bytes: number) => z.string().max(200).regex(/^[\w-]+={0,2}$/).refine((k) => Buffer.from(k, 'base64url').length === bytes, 'This key is not the right size.')
const Subscription = z.strictObject({ endpoint: address, keys: z.strictObject({ p256dh: key(65), auth: key(16) }) })
const Leaving = z.strictObject({ endpoint: address.optional() })

/** B9. Push notifications: subscribing and leaving. */
export function pushRoutes(deps: Deps) {
  const router = Router()
  /** Null when push is not set up, so the website does not offer it. */
  router.get('/push/key', (_req, res) => void res.json({ key: vapidOf(deps.config)?.publicKey ?? null }))

  router.post('/me/push', async (req, res) => {
    const { _id: citizenId } = await needActive(deps, res)
    const sent = read(Subscription, req.body)
    const endpoint = pushAddress(sent.endpoint)
    if (!endpoint) throw refuse.invalid('This browser’s push service is not one we know.', { endpoint: 'Not a known push service.' })
    const table = deps.on('pushSubscriptions')
    // One row for each browser. It belongs to whoever is signed in there now.
    const keep = () => table.updateOne({ endpoint }, { $set: { citizenId, keys: sent.keys, at: deps.now() }, $setOnInsert: { _id: randomUUID() } }, { upsert: true })
    await keep().catch((error) => { if (isTaken(error)) return keep(); throw error })
    // The oldest make room. Not in a transaction on purpose: whoever adds last looks last and sees them all,
    // while two transactions would each miss the other's.
    const spare = await table.find({ citizenId }, { projection: { _id: 1 } }).sort({ at: -1, _id: 1 }).skip(MOST_DEVICES).toArray()
    if (spare.length) await table.deleteMany({ _id: { $in: spare.map((s) => s._id) } })
    res.status(204).end()
  })

  /** Without an address, every browser of theirs is forgotten. Also open to a paused account: leaving is always allowed. */
  router.delete('/me/push', async (req, res) => {
    const { citizenId } = needCitizen(res)
    const { endpoint } = read(Leaving, req.body)
    await deps.on('pushSubscriptions').deleteMany({ citizenId, ...(endpoint !== undefined && { endpoint: pushAddress(endpoint) ?? endpoint }) })
    res.status(204).end()
  })
  return router
}
