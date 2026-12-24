import type { Deps } from './deps'
import { refuse } from './errors'
import { isTaken } from './db'

const MIN = 60_000
const HOUR = 60 * MIN
/** How often one person, or one network, may do something. */
export const limits = {
  codePerPerson: { most: 3, every: 15 * MIN },
  codePerNetwork: { most: 10, every: HOUR },
  verifyPerNetwork: { most: 30, every: HOUR },
  reportsPerHour: { most: 5, every: HOUR },
  reportsPerDay: { most: 15, every: 24 * HOUR },
  comments: { most: 10, every: 10 * MIN },
  aiChecks: { most: 10, every: HOUR },
  /** The public page's "try it" box, by network. */
  aiGuests: { most: 20, every: HOUR },
  uploads: { most: 20, every: HOUR },
  flags: { most: 20, every: 24 * HOUR },
  requests: { most: 5, every: 24 * HOUR },
} as const

/** Counts one more, and refuses when that is too many. Kept in the database, so a restart forgives nobody. */
export async function spend(deps: Deps, limit: keyof typeof limits, who: string): Promise<void> {
  const { most, every } = limits[limit]
  const now = deps.now()
  const from = Math.floor(now / every) * every
  const count = async () => deps.on('limits').findOneAndUpdate({ _id: `${limit}:${who}:${from}` }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(from + every + MIN) } }, { upsert: true, returnDocument: 'after' })
  // Two first requests at the same moment can both try to insert.
  const row = await count().catch((error) => { if (isTaken(error)) return count(); throw error })
  if (row && row.count > most) throw refuse.tooMany((from + every - now) / 1000)
}
