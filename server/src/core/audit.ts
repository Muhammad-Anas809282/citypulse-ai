import { createHmac } from 'node:crypto'
import type { ClientSession } from 'mongodb'
import type { AuditEntry } from '@/domain/audit'
import type { Deps } from './deps'
import type { AuditDoc } from './docs'

/** The same words in the same order, however the object was built or came back from the database. */
const steady = (value: unknown): string =>
  Array.isArray(value) ? `[${value.map(steady).join(',')}]`
    : value && typeof value === 'object' ? `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${steady(v)}`).join(',')}}`
      : JSON.stringify(value ?? null)

export const sealOf = (secret: string, entry: Omit<AuditDoc, 'seal'>) => createHmac('sha256', secret).update(steady(entry)).digest('hex')

/**
 * Writes one entry, sealed to the one before it. Always inside `together`, with the change it describes, so
 * neither can exist without the other. Nothing in this server changes or deletes an entry.
 */
export async function record(deps: Deps, session: ClientSession, actor: { id: string; name: string }, entry: Omit<AuditEntry, 'id' | 'at' | 'actor' | 'seal'>): Promise<void> {
  // Two writers at once meet on this counter, and the second one starts again.
  const { next: number } = (await deps.on('counters').findOneAndUpdate({ _id: 'audit' }, { $inc: { next: 1 } }, { session, upsert: true, returnDocument: 'after' }))!
  const last = await deps.on('auditLog').findOne({ number: number - 1 }, { session })
  const made: Omit<AuditDoc, 'seal'> = { _id: `audit-${number}`, number, at: deps.now(), actorId: actor.id, actor: actor.name, previous: last?.seal ?? '', ...entry }
  await deps.on('auditLog').insertOne({ ...made, seal: sealOf(deps.config.AUDIT_SECRET, made) }, { session })
}

/** The number of the first entry that was changed, added from outside, or follows a missing one. Null when the log is whole. */
export async function brokenAt(deps: Deps): Promise<number | null> {
  let [expected, previous] = [1, '']
  for await (const { seal, ...entry } of deps.on('auditLog').find().sort({ number: 1 })) {
    if (entry.number !== expected || entry.previous !== previous || seal !== sealOf(deps.config.AUDIT_SECRET, entry)) return expected
    expected++
    previous = seal
  }
  const count = await deps.on('counters').findOne({ _id: 'audit' })
  return count && count.next >= expected ? expected : null
}
