import { randomUUID } from 'node:crypto'
import { Router, type Response } from 'express'
import type { ClientSession, Collection, Db } from 'mongodb'
import type { Deps } from '../../core/deps'
import { refuse } from '../../core/errors'
import { may, needAdmin, type StaffWho } from '../../core/who'
import { act, lower, othersHold, tellOffice, type Entry, type Person, type Step } from './common'
import { kinds, type BodyOf, type Change, type Kind } from './changes'

/** Changes that wait for a second administrator. */

interface ProposalDoc {
  _id: string
  kind: Kind
  targetId: string
  body: Record<string, unknown>
  entry: Entry
  by: Person
  at: number
  state: 'open' | 'agreed' | 'withdrawn'
  decidedBy?: Person
  decidedAt?: number
}

const ready = new WeakMap<Db, Promise<Collection<ProposalDoc>>>()
/** The collection, with its indexes made the first time somebody needs it. Outside any transaction, where indexes cannot be made. */
function proposals({ db }: Pick<Deps, 'db'>): Promise<Collection<ProposalDoc>> {
  const made = ready.get(db) ?? (async () => {
    const collection = db.collection<ProposalDoc>('adminProposals')
    await collection.createIndexes([{ key: { kind: 1, targetId: 1 }, unique: true, partialFilterExpression: { state: 'open' }, name: 'one_open_proposal' }, { key: { state: 1, at: 1 } }])
    return collection
  })()
  ready.set(db, made)
  // A failure must not be remembered for ever.
  made.catch(() => ready.delete(db))
  return made
}

/** Whoever a change is about steps back, as long as there is anybody else. */
const stepsBack = async (deps: Deps, me: string, { kind, targetId, by }: ProposalDoc, session?: ClientSession) => targetId === me && (await othersHold(deps, session, kinds[kind].needs, [me, by.id]))

const prepare = <K extends Kind>(step: Step, kind: K, body: BodyOf<K>) => (kinds[kind].prepare as (step: Step, body: BodyOf<K>) => Promise<Change>)(step, body)

/** Makes the change, or keeps it until somebody else agrees. Answers the request either way. */
export async function carryOut<K extends Kind>(deps: Deps, res: Response, kind: K, body: BodyOf<K>): Promise<void> {
  const admin = needAdmin(res, kinds[kind].needs)
  const waiting = await proposals(deps)
  const id = await act(deps, admin, async (step) => {
    const { session, by } = step
    const change = await prepare(step, kind, body)
    if (!change.two || !(await othersHold(deps, session, kinds[kind].needs, [by.id]))) {
      await change.apply()
      const note = [change.entry.note, change.two && 'Nobody else could agree to this, because no other administrator has this power.'].filter(Boolean).join(' ')
      return { entry: { ...change.entry, ...(note && { note }) } }
    }
    if (await waiting.countDocuments({ kind, targetId: change.targetId, state: 'open' }, { session, limit: 1 })) throw refuse.conflict('A change to this already waits for a second administrator.')
    const _id = randomUUID()
    await waiting.insertOne({ _id, kind, targetId: change.targetId, body: { ...body, ...change.keep }, entry: change.entry, by, at: deps.now(), state: 'open' }, { session })
    tellOffice(step, 'platform')
    return { entry: { ...change.entry, action: `Proposed a change: ${lower(change.entry.action)}` }, answer: _id }
  })
  if (id) return void res.status(202).json({ done: false, proposalId: id, message: 'Another administrator has to agree before this takes effect.' })
  res.json({ done: true })
}

export const proposalRoutes = (deps: Deps) => {
  const own = (admin: StaffWho) => (Object.keys(kinds) as Kind[]).filter((k) => may(admin, kinds[k].needs))
  /** The proposal, for someone who holds its power. */
  const find = async (admin: StaffWho, _id: string, session: ClientSession) => {
    const found = await (await proposals(deps)).findOne({ _id }, { session })
    if (!found) throw refuse.missing('This proposal')
    if (!own(admin).includes(found.kind)) throw refuse.forbidden()
    if (found.state !== 'open') throw refuse.conflict('Somebody has already answered this.')
    return found
  }
  const close = async (found: ProposalDoc, state: 'agreed' | 'withdrawn', { session, by }: Step) => {
    const { modifiedCount } = await (await proposals(deps)).updateOne({ _id: found._id, state: 'open' }, { $set: { state, decidedBy: by, decidedAt: deps.now() } }, { session })
    if (!modifiedCount) throw refuse.conflict('Somebody has already answered this.')
  }

  return Router()
    .get('/admin/proposals', async (_req, res) => {
      const admin = needAdmin(res, 'feed.view')
      const list = await (await proposals(deps)).find({ state: 'open', kind: { $in: own(admin) } }).sort({ at: 1 }).limit(200).toArray()
      const about = await Promise.all(list.map((p) => stepsBack(deps, admin.staffId, p)))
      res.json({ proposals: list.map(({ _id, kind, by, at, entry }, i) => ({ id: _id, kind, at, by: by.name, mine: by.id === admin.staffId, aboutMe: about[i], ...entry })) })
    })
    .post('/admin/proposals/:id/agree', async (req, res) => {
      const admin = needAdmin(res, 'feed.view')
      await proposals(deps)
      await act(deps, admin, async (step) => {
        const { session, by } = step
        const found = await find(admin, req.params.id, session)
        if (found.by.id === by.id) throw refuse.forbidden('Somebody else has to agree. You proposed this yourself.')
        if (await stepsBack(deps, by.id, found, session)) throw refuse.forbidden('This is about you, so another administrator has to agree.')
        const { needs } = kinds[found.kind]
        if (!(await deps.on('staff').countDocuments({ _id: found.by.id, role: 'admin', revokedAt: null, powers: needs }, { session, limit: 1 }))) throw refuse.conflict(`${found.by.name} may no longer propose this. Turn it down, and propose it yourself.`)
        // Checked again as the person who asked for it: what they may not do, nobody can agree to.
        const change = await prepare({ ...step, by: found.by }, found.kind, found.body as BodyOf<Kind>)
        await close(found, 'agreed', step)
        await change.apply()
        tellOffice(step, 'platform')
        return { entry: { ...change.entry, note: [change.entry.note, `Proposed by ${found.by.name}.`].filter(Boolean).join(' ') } }
      })
      res.json({ done: true })
    })
    /** The person who asked takes it back, or somebody else turns it down. */
    .post('/admin/proposals/:id/withdraw', async (req, res) => {
      const admin = needAdmin(res, 'feed.view')
      await proposals(deps)
      await act(deps, admin, async (step) => {
        const found = await find(admin, req.params.id, step.session)
        await close(found, 'withdrawn', step)
        tellOffice(step, 'platform')
        return { entry: { ...found.entry, action: `${found.by.id === step.by.id ? 'Withdrew a proposal' : 'Turned a proposal down'}: ${lower(found.entry.action)}` } }
      })
      res.json({ done: true })
    })
}
