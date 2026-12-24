import { randomUUID } from 'node:crypto'
import { isTaken, type Database } from '../../core/db'
import type { Deps } from '../../core/deps'

/**
 * One job, one server at a time. The lease is also the timetable: after a run it lasts until the job is due
 * again, so a second copy of the server, or one that has just restarted, does not do the same work early.
 */
interface Lease { _id: string; holder: string; until: Date }

/**
 * How long a run is left alone, so also how soon a job is tried again after a crash or a failure. A run that
 * takes longer may be joined by another server, which is safe: every job can run beside itself.
 */
const HOLD = 2 * 60_000

const indexed = new WeakMap<Database['db'], Promise<unknown>>()
async function leases(deps: Deps) {
  const found = deps.db.collection<Lease>('leases')
  let made = indexed.get(deps.db)
  // Leases of jobs that no longer exist are forgotten. Made on first use, and tried again if that failed.
  if (!made) indexed.set(deps.db, (made = found.createIndex({ until: 1 }, { expireAfterSeconds: 30 * 86_400 }).catch((error) => { indexed.delete(deps.db); throw error })))
  await made
  return found
}

/** Runs `work` if the job is due and nobody else is doing it. False when it was not this server's turn. */
export async function runJob(deps: Deps, name: string, every: number, work: (deps: Deps) => Promise<unknown>): Promise<boolean> {
  const table = await leases(deps)
  const holder = randomUUID()
  const from = deps.now()
  try {
    await table.updateOne({ _id: name, until: { $lte: new Date(from) } }, { $set: { holder, until: new Date(from + HOLD) } }, { upsert: true })
  } catch (error) {
    // Somebody holds it, so the upsert tried to add a second one with the same name.
    if (isTaken(error)) return false
    throw error
  }
  /** A little short of the full time, so a timer that fires on the dot is not turned away. */
  const next = (after: number) => table.updateOne({ _id: name, holder }, { $set: { until: new Date(from + after - Math.min(5000, after / 10)) } })
  try {
    await work(deps)
  } catch (error) {
    await next(Math.min(every, HOLD))
    throw error
  }
  await next(every)
  return true
}

/**
 * What went wrong, without what it was about. A database error can quote the document it refused, so the
 * message is left out and only its kind, its number and the lines of code are kept.
 */
export function failed(deps: Pick<Deps, 'log'>, job: string, error: unknown): void {
  const { name, code, stack } = (error ?? {}) as { name?: string; code?: unknown; stack?: string }
  deps.log({ level: 'error', job, error: name ?? 'Error', code, at: stack?.split('\n').filter((l) => l.startsWith('    at ')).slice(0, 5).map((l) => l.trim()) })
}
