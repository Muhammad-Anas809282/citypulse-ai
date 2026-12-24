import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { record } from '../core/audit'
import type { Deps } from '../core/deps'
import type { Name } from '../core/docs'
import { makeIndexes } from '../core/indexes'
import { adminPowers, demoAudit, demoDocuments, referenceDocuments, type Documents } from './documents'

/** Adds the documents whose id is not there yet. What someone has changed since stays as they left it. */
async function addMissing(deps: Deps, documents: Documents): Promise<void> {
  for (const [name, list] of Object.entries(documents) as [Name, { _id: string }[]][]) {
    if (!list.length) continue
    await deps.db.collection<{ _id: string }>(name).bulkWrite(list.map(({ _id, ...rest }) => ({ updateOne: { filter: { _id }, update: { $setOnInsert: rest }, upsert: true } })))
  }
}

/** Safe for any database, production too. */
export async function seedReference(deps: Deps, now: number): Promise<void> {
  await makeIndexes(deps)
  const { zones, ...rest } = referenceDocuments(now)
  // Zones are redrawn by administrators, so a department that has any is left alone.
  const drawn = new Set(await deps.on('zones').distinct('departmentId'))
  await addMissing(deps, { ...rest, zones: zones.filter((z) => !drawn.has(z.departmentId)) })
}

/** Why the invented data must not go into this database, or null. */
export function demoRefusal({ config, db }: Pick<Deps, 'config' | 'db'>): string | null {
  if (config.NODE_ENV === 'production') return 'The demo seed empties the database, so it does not run when NODE_ENV is production.'
  return /dev|staging|test/i.test(db.databaseName) ? null : `The demo seed empties the database, so the name must contain dev, staging or test. "${db.databaseName}" does not.`
}

/** Empties the database and fills it with the website's demo city. */
export async function seedDemo(deps: Deps, now: number): Promise<void> {
  const refusal = demoRefusal(deps)
  if (refusal) throw new Error(refusal)
  // Every collection, so no session, upload or counter of the last city lives on. Indexes stay.
  for (const { name } of await deps.db.listCollections({ type: 'collection' }, { nameOnly: true }).toArray()) await deps.db.collection(name).deleteMany({})
  await seedReference(deps, now)
  await addMissing(deps, demoDocuments(now))
  const staff = await deps.on('staff').find({}, { projection: { name: 1 } }).toArray()
  for (const { id, at, actor, seal, ...entry } of demoAudit(now)) {
    const actorId = staff.find((s) => s.name === actor)?._id ?? 'demo'
    // Dated when it happened, not when it was loaded.
    await deps.together((session) => record({ ...deps, now: () => at }, session, { id: actorId, name: actor }, entry))
  }
}

export const FirstAdmin = z.strictObject({
  staffNo: z.string().trim().regex(/^[A-Z]{2,6}-\d{4}$/, 'Use a number such as CP-0001.'),
  name: z.string().trim().min(3, 'Enter the full name.'),
  email: z.email('Enter a work email address.'),
})

/** The one account nobody else can make. Refused as soon as any administrator exists. */
export async function createFirstAdmin(deps: Deps, person: z.input<typeof FirstAdmin>): Promise<string> {
  const { staffNo, name, email } = FirstAdmin.parse(person)
  await makeIndexes(deps)
  const id = randomUUID()
  await deps.together(async (session) => {
    // Two runs at once meet on the audit counter. The second starts again and finds the first one here.
    if (await deps.on('staff').findOne({ role: 'admin' }, { session })) throw new Error('There is an administrator already. Add others from the administration screens.')
    await deps.on('staff').insertOne({ _id: id, staffNo, name, title: 'Platform administrator', role: 'admin', departmentId: null, zoneId: null, workEmail: email.toLowerCase(), powers: adminPowers, revokedAt: null }, { session })
    await record(deps, session, { id: 'setup', name: 'Setup command' }, { area: 'people', action: 'Created the first administrator', target: { kind: 'staff', id, label: name } })
  })
  return id
}
