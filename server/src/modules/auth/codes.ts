import { hashOf, lock, newCode, newToken, same, unlock } from '../../core/crypto'
import type { Deps } from '../../core/deps'
import type { ClientSession } from 'mongodb'
import { refuse, Refusal } from '../../core/errors'

/** Wrong codes allowed before a new one is needed. */
const TRIES = 3
export const CODE_LIFE = 5 * 60_000
/** Long enough to type a name, or to set up an authenticator app. */
const PASS_LIFE = 15 * 60_000

type Kind = 'citizen' | 'staff'
const wrong = (left: number) => new Refusal(400, 'wrong_code', left ? 'That code does not match. Check it, or send a new one.' : 'That code no longer works. Send a new one.', { left: String(left) })
const hashFor = (deps: Deps, id: string, code: string) => hashOf(deps.config.APP_SECRET, 'code', `${id}|${code}`)

/** Whoever a code is for, as the database knows them. It cannot be turned back into an address or a staff number. */
export const subjectOf = (deps: Deps, kind: Kind, value: string) => hashOf(deps.config.APP_SECRET, 'code-subject', `${kind}|${value}`)

/** Makes a code and forgets the one before it, so only one works at a time. */
export async function makeCode(deps: Deps, subject: string): Promise<string> {
  const code = newCode()
  await deps.on('codes').replaceOne({ _id: subject }, { codeHash: hashFor(deps, subject, code), left: TRIES, expiresAt: new Date(deps.now() + CODE_LIFE) }, { upsert: true })
  return code
}

/** Pays with a try before it looks, so guesses sent together cannot share one. Returns the tries that are left. */
async function pay(deps: Deps, id: string) {
  const row = await deps.on('codes').findOneAndUpdate({ _id: id, left: { $gt: 0 }, expiresAt: { $gt: new Date(deps.now()) } }, { $inc: { left: -1 } }, { returnDocument: 'after' })
  if (!row) throw wrong(0)
  return row
}

/** Uses up a code. Refuses when it is wrong, too old, or already used. */
export async function useCode(deps: Deps, subject: string, code: string): Promise<void> {
  const row = await pay(deps, subject)
  if (!same(row.codeHash, hashFor(deps, subject, code))) throw wrong(row.left)
  // The right code sent twice at once: only one of them finds it here.
  const { deletedCount } = await deps.on('codes').deleteOne({ _id: subject, codeHash: row.codeHash })
  if (!deletedCount) throw wrong(0)
}

/* ---------- Passes ---------- */

/** What someone has already proved, carried by their browser between two steps. Sealed, so it can be neither read nor changed. */
export type Pass =
  | { for: 'join'; email: string }
  | { for: 'totp'; staffId: string }
  | { for: 'enrol'; staffId: string; secret?: string }
type Sealed<P extends Pass> = P & { ticket: string; until: number }

const seal = (deps: Deps, pass: Sealed<Pass>) => lock(deps.config.APP_SECRET, 'pass', JSON.stringify(pass))
const rowOf = (deps: Deps, ticket: string) => `pass-${hashOf(deps.config.APP_SECRET, 'pass-ticket', ticket)}`
const tooLate = () => refuse.conflict('That took too long, or was already used. Start again with a new code.')

/** Good once, for a quarter of an hour. */
export async function givePass(deps: Deps, pass: Pass): Promise<string> {
  const [ticket, until] = [newToken(), deps.now() + PASS_LIFE]
  await deps.on('codes').insertOne({ _id: rowOf(deps, ticket), codeHash: '', left: TRIES, expiresAt: new Date(until) })
  return seal(deps, { ...pass, ticket, until })
}
export function readPass<F extends Pass['for']>(deps: Deps, sealed: string, wanted: F): Sealed<Extract<Pass, { for: F }>> {
  let pass: Sealed<Pass>
  try {
    pass = JSON.parse(unlock(deps.config.APP_SECRET, 'pass', sealed))
  } catch {
    throw tooLate()
  }
  if (pass.for !== wanted || pass.until <= deps.now()) throw tooLate()
  return pass as Sealed<Extract<Pass, { for: F }>>
}
/** The same pass with more in it. It is still good only once. */
export const extendPass = <P extends Sealed<Pass>>(deps: Deps, pass: P, more: Partial<P>) => seal(deps, { ...pass, ...more })
/** One try at whatever the pass is for. */
export const tryPass = async (deps: Deps, pass: Sealed<Pass>): Promise<number> => (await pay(deps, rowOf(deps, pass.ticket))).left
export const wrongFor = wrong
export async function spendPass(deps: Deps, pass: Sealed<Pass>, session?: ClientSession): Promise<void> {
  const { deletedCount } = await deps.on('codes').deleteOne({ _id: rowOf(deps, pass.ticket) }, { session })
  if (!deletedCount) throw tooLate()
}
