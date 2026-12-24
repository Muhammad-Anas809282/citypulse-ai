import type { Filter } from 'mongodb'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { districtAt } from '@/domain/city'
import { seedCommunity } from '@/data/community'
import { districts } from '@/data/geo/districts'
import { brokenAt } from '../src/core/audit'
import type { Name, ReportDoc } from '../src/core/docs'
import { fromPoint, inKarachi, toPoint } from '../src/core/geo'
import { createFirstAdmin, seedDemo, seedReference } from '../src/seed'
import { adminPowers, referenceDocuments, visibilityOf } from '../src/seed/documents'
import { openServer } from './harness'

const now = Date.UTC(2026, 11, 25, 9)
let s: Awaited<ReturnType<typeof openServer>>
beforeAll(async () => { s = await openServer() })
afterAll(() => s?.close())

/** Everything in the database, in a fixed order. */
async function everything() {
  const names = (await s.deps.db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort()
  return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await s.deps.db.collection(n).find().sort({ _id: 1 }).toArray()] as const)))
}
const count = (name: Name) => s.deps.on(name).countDocuments()

describe('the demo seed', () => {
  beforeAll(() => seedDemo(s.deps, now))

  it('loads twice with the same result', async () => {
    const first = await everything()
    await s.deps.on('sessions').insertOne({ _id: 'left-over', kind: 'citizen', subjectId: 'x', createdAt: 1, seenAt: 1, expiresAt: new Date(now) })
    await seedDemo(s.deps, now)
    const second = await everything()
    expect(second.sessions).toEqual([])
    expect(second).toEqual({ ...first, sessions: [] })
  })

  it('holds what the website’s snapshot holds', async () => {
    const snapshot = seedCommunity(now)
    const engaged = Object.values(snapshot.engagement).flatMap((e) => Object.values(e).flat()).length
    expect([await count('citizens'), await count('reports'), await count('comments'), await count('notifications'), await count('engagements')])
      .toEqual([snapshot.citizens.length, snapshot.reports.length, snapshot.comments.length, snapshot.notifications.length, engaged])
    for (const r of snapshot.reports) expect(await s.deps.on('reports').findOne({ _id: r.id })).toMatchObject({ confirmCount: r.confirmCount, followerCount: r.followerCount, status: r.status })
    for (const name of ['staff', 'officers', 'workOrders', 'roster', 'staffRequests', 'flags', 'appeals', 'signals', 'pulseDays', 'commutes', 'journeys', 'modelRuns', 'departments', 'categories', 'areas', 'districts', 'zones', 'platform'] as const) expect(await count(name), name).toBeGreaterThan(0)
  })

  it('puts every report at a point inside Karachi, in a district', async () => {
    for (const r of await s.deps.on('reports').find().toArray()) {
      const at = fromPoint(r.location)
      expect(at).toEqual(r.position)
      expect(inKarachi(at), r._id).toBe(true)
      expect(r.districtId, r._id).toBe(districtAt(at, districts)!.id)
    }
  })

  it('hides what a moderator has not passed', async () => {
    const hidden = await s.deps.on('reports').find({ visibility: { $ne: 'public' } }).sort({ _id: 1 }).toArray()
    expect(hidden.map((r) => [r._id, r.visibility])).toEqual([['KHI-2042', 'held'], ['KHI-2043', 'held'], ['KHI-2044', 'held']])
    // Declined by a department, so still public.
    expect((await s.deps.on('reports').findOne({ _id: 'KHI-1998' }))!.visibility).toBe('public')
    const refused = { status: 'rejected' as const, authorId: 'a', history: [{ id: 'e', status: 'rejected' as const, at: 1, by: 'moderator' as const }] }
    expect(visibilityOf(refused)).toBe('refused')
  })

  it('leaves the audit chain whole, each entry dated when it happened', async () => {
    expect(await brokenAt(s.deps)).toBeNull()
    const log = await s.deps.on('auditLog').find().sort({ number: 1 }).toArray()
    expect(log).toHaveLength(8)
    expect(log.every((e) => e.at < now && e.actorId.length > 0 && e.actorId !== 'demo')).toBe(true)
    expect(log.map((e) => e.at)).toEqual(log.map((e) => e.at).sort((a, b) => a - b))
  })

  it('numbers the next report after the last one', async () => {
    const next = await s.deps.on('counters').findOneAndUpdate({ _id: 'reports' }, { $inc: { next: 1 } }, { returnDocument: 'after' })
    expect(next!.next).toBe(2045)
  })

  it('invents no real address', async () => {
    for (const p of await s.deps.on('staff').find().toArray()) expect(p.workEmail).toMatch(/\.example$/)
  })

  it('answers the main questions from an index', async () => {
    const { deps } = s
    const reports = (filter: Filter<ReportDoc>) => deps.on('reports').find(filter).sort({ createdAt: -1 }).limit(20)
    const plans = {
      'public feed': await reports({ visibility: 'public' }).explain(),
      'department queue': await reports({ departmentId: 'kwsc', status: { $in: ['submitted', 'under_review', 'assigned'] } }).explain(),
      'near a point': await deps.on('reports').find({ location: { $near: { $geometry: toPoint([24.92, 67.09]), $maxDistance: 1000 } } }).explain(),
      'unread notifications': await deps.on('notifications').find({ recipientId: 'demo-citizen', read: false }).explain(),
    }
    for (const [name, plan] of Object.entries(plans)) {
      const won = JSON.stringify((plan as { queryPlanner: { winningPlan: unknown } }).queryPlanner.winningPlan)
      expect(won, name).toMatch(/IXSCAN|GEO_NEAR_2DSPHERE/)
      expect(won, name).not.toContain('COLLSCAN')
    }
  })

  it('refuses production, and a database that is not named for trying things', async () => {
    const before = await count('reports')
    await expect(seedDemo({ ...s.deps, config: { ...s.deps.config, NODE_ENV: 'production' } }, now)).rejects.toThrow('production')
    const real = { databaseName: 'citypulse' } as typeof s.deps.db
    await expect(seedDemo({ ...s.deps, db: real }, now)).rejects.toThrow('dev, staging or test')
    expect(await count('reports')).toBe(before)
  })
})

describe('the reference seed and the first administrator', () => {
  it('only add what is missing', async () => {
    const { deps } = s
    await deps.db.dropDatabase()
    await seedReference(deps, now)
    const made = referenceDocuments(now)
    for (const [name, list] of Object.entries(made)) expect(await count(name as Name), name).toBe(list.length)
    expect(await count('reports') + await count('citizens') + await count('staff')).toBe(0)
    await deps.on('departments').updateOne({ _id: 'kwsc' }, { $set: { remit: 'Changed by an administrator' } })
    await deps.on('zones').deleteOne({ _id: 'kwsc-west' })
    await deps.on('areas').deleteOne({ _id: 'Lyari' })
    await seedReference(deps, now + 1)
    expect((await deps.on('departments').findOne({ _id: 'kwsc' }))!.remit).toBe('Changed by an administrator')
    expect(await count('zones')).toBe(made.zones.length - 1)
    expect(await count('areas')).toBe(made.areas.length)
    expect((await deps.on('platform').findOne({ _id: 'platform' }))!.at).toBe(now)
  })

  it('make one administrator, once, and write it down', async () => {
    const { deps } = s
    const person = { staffNo: 'CP-0001', name: 'First Person', email: 'first@citypulse.example' }
    await expect(createFirstAdmin(deps, { ...person, email: 'nobody' })).rejects.toThrow()
    const both = await Promise.allSettled([createFirstAdmin(deps, person), createFirstAdmin(deps, { ...person, staffNo: 'CP-0002' })])
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    await expect(createFirstAdmin(deps, { ...person, staffNo: 'CP-0003' })).rejects.toThrow('already')
    expect(await deps.on('staff').find().toArray()).toMatchObject([{ role: 'admin', powers: adminPowers, departmentId: null }])
    expect(await count('auditLog')).toBe(1)
    expect(await brokenAt(deps)).toBeNull()
  })
})
