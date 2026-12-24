import type { ClientSession } from 'mongodb'
import { z } from 'zod'
import { can, capabilities, type Capability } from '@/domain/access'
import type { AuditEntry } from '@/domain/audit'
import { identify } from '@/domain/community'
import { reasonProblem } from '@/domain/platform'
import type { CommunityEvent } from '@/domain/types'
import { record } from '../../core/audit'
import { isTaken, out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import type { CitizenDoc } from '../../core/docs'
import { refuse } from '../../core/errors'

/** What every change by an administrator shares: one transaction, one entry in the log, and news for whoever works with it. */

export type Entry = Omit<AuditEntry, 'id' | 'at' | 'actor' | 'seal'>
export interface Person { id: string; name: string }
export interface Step {
  deps: Deps
  session: ClientSession
  later: (then: () => void | Promise<void>) => void
  by: Person
}

/** Runs one change with its entry. When any part fails, neither is kept. */
export async function act<T>(deps: Deps, { staffId, name }: { staffId: string; name: string }, work: (step: Step) => Promise<{ entry: Entry | null; answer?: T }>): Promise<T | undefined> {
  try {
    return await deps.together(async (session, later) => {
      const by = { id: staffId, name }
      const { entry, answer } = await work({ deps, session, later, by })
      if (entry) await record(deps, session, by, entry)
      return answer
    })
  } catch (error) {
    // Two people made the same thing at the same moment. The database let one of them through.
    throw isTaken(error) ? refuse.conflict() : error
  }
}

/** What an administrator may be given. The rest comes with the role. */
export const powers = (Object.keys(capabilities) as Capability[]).filter((c) => can('admin', c) && !c.endsWith('.view'))
export const Power = z.enum(powers as [Capability, ...Capability[]])
export const Note = z.string().trim().max(1000)

/** A reason that somebody will read, checked with the rule of the screens. */
export function reasonIn(text: string | undefined, field = 'note'): string {
  const problem = reasonProblem(text ?? '')
  if (problem) throw refuse.invalid(problem, { [field]: problem })
  return text!.trim()
}

/** How the log names someone. It is read by people who may not know a hidden name. */
export const aboutCitizen = (c: CitizenDoc) => ({ kind: 'citizen' as const, id: c._id, label: identify(out(c), null).name })

const changed = (what: 'platform' | 'city' | 'directory'): CommunityEvent => ({ type: 'changed', what })
/** Everyone has to load this again. */
export const tellAll = ({ deps, later }: Step, what: 'platform' | 'city' | 'directory') => later(() => deps.publish(room.everyone, changed(what)))
/** Only the administrators have to. Visitors gain nothing from hearing that something in the office moved. */
export const tellOffice = ({ deps, later }: Step, ...what: ('platform' | 'directory')[]) =>
  later(async () => {
    const admins = await deps.on('staff').find({ role: 'admin', revokedAt: null }, { projection: { _id: 1 } }).toArray()
    if (admins.length) for (const w of what) deps.publish(admins.map((a) => room.staff(a._id)), changed(w))
  })

/** Whether anybody else holds this power now, apart from these. */
export const othersHold = async (deps: Deps, session: ClientSession | undefined, power: Capability, except: string[]): Promise<boolean> =>
  (await deps.on('staff').countDocuments({ role: 'admin', revokedAt: null, powers: power, _id: { $nin: except } }, { session, limit: 1 })) > 0

/** How the log names a report that a moderator turned down. An appeal looks for this, to find out who did. */
export const TURNED_DOWN = 'Turned a report down'

export const lower = (text: string) => text.replace(/^./, (c) => c.toLowerCase())
