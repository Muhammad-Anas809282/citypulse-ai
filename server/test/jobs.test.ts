/**
 * The computer stands far from Karachi for this whole file, as a server does. Set before any date is made.
 */
process.env.TZ = 'America/Los_Angeles'

import { sendNotification } from 'web-push'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { districts } from '@/data/geo/districts'
import { modeRules, travelModes, type Commute, type CommuteCheck, type Place, type RouteHazard } from '@/domain/commute'
import { alertWords } from '@/domain/commuteWords'
import { defaultRules, defaultSettings } from '@/domain/platform'
import { record } from '../src/core/audit'
import type { CitizenDoc, CommuteDoc, ReportDoc } from '../src/core/docs'
import { toArea, toPoint } from '../src/core/geo'
import { jobs, startJobs } from '../src/modules/jobs'
import { commuteAlerts, roadsOpened } from '../src/modules/jobs/commutes'
import { runJob } from '../src/modules/jobs/lease'
import { pushAddress, pushTo } from '../src/modules/jobs/push'
import { dailyScore } from '../src/modules/jobs/score'
import { checkAudit, keepSeal } from '../src/modules/jobs/seal'
import { forgetJourneys, remindAboutRepairs, sweepUploads, takeDownNotices } from '../src/modules/jobs/tidy'
import { openServer } from './harness'

// No push service is ever called from a test.
vi.mock('web-push', () => ({ sendNotification: vi.fn() }))
const sent = vi.mocked(sendNotification)

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
/** Monday 4 January 2027, on a clock in Karachi, which is five hours ahead of UTC all year. */
const karachi = (hour: number, minute = 0, day = 4) => Date.UTC(2027, 0, day, hour - 5, minute)

const vapid = { VAPID_PUBLIC_KEY: 'public', VAPID_PRIVATE_KEY: 'private', VAPID_SUBJECT: 'mailto:team@citypulse.example' }
const keys = { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') }

let s: Awaited<ReturnType<typeof openServer>>
beforeAll(async () => { s = await openServer(vapid) })
afterAll(() => s?.close())
beforeEach(async () => {
  s.at(null)
  sent.mockReset().mockResolvedValue({ statusCode: 201, body: '', headers: {} })
  s.log.mockClear()
  s.events.length = 0
  for (const { name } of await s.deps.db.listCollections().toArray()) await s.deps.db.collection(name).deleteMany({})
})

const home: Place = { id: 'home', name: 'Home', area: 'Gulshan-e-Iqbal', position: [24.9215, 67.0933], kind: 'home' }
const office: Place = { id: 'work', name: 'Office', area: 'Saddar', position: [24.8556, 67.0299], kind: 'work' }
const citizen = (id: string, more: Partial<CitizenDoc> = {}): CitizenDoc => ({ _id: id, name: `Name ${id}`, bio: '', homeArea: 'Gulshan-e-Iqbal', followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 1, ...more })
const commute = (id: string, more: Partial<CommuteDoc> = {}, alerts: Partial<Commute['alerts']> = {}): CommuteDoc => ({
  _id: id, ownerId: 'ayesha', name: 'To work', kind: 'work', from: home, to: office, by: 'car', days: [0, 1, 2, 3, 4, 5, 6], leaveAt: '07:30',
  alerts: { on: true, delay: 10, water: true, reports: true, ...alerts }, createdAt: 1, lastAlertAt: null, nextDueAt: null, ...more,
})
/** Water over the whole neighbourhood of the office, so every way in goes through it. */
const flood = (depth: number) => {
  const [lat, lng] = office.position
  const ring: [number, number][] = [[lat - 0.006, lng - 0.006], [lat - 0.006, lng + 0.006], [lat + 0.006, lng + 0.006], [lat + 0.006, lng - 0.006]]
  return { _id: 'flood-1', kind: 'flood' as const, title: 'I. I. Chundrigar Road, near the station', area: 'Saddar', at: office.position, note: '', updatedAt: 1, reportIds: [], ring, depthCm: { now: depth, soon: depth }, source: 'test' }
}
const world = async (depth: number | null = 80, ...commutes: CommuteDoc[]) => {
  await s.deps.on('citizens').insertOne(citizen('ayesha'))
  await s.deps.on('commutes').insertMany(commutes.length ? commutes : [commute('c1')])
  if (depth !== null) await s.deps.on('signals').insertOne(flood(depth))
  await s.deps.on('pushSubscriptions').insertOne({ _id: 'p1', citizenId: 'ayesha', endpoint: 'https://fcm.googleapis.com/fcm/send/one', keys, at: 1 })
}
const alerts = () => s.deps.on('notifications').find({ kind: 'commute' }).toArray()
const saved = async (id = 'c1') => (await s.deps.on('commutes').findOne({ _id: id }))!
const errors = () => s.log.mock.calls.map(([line]) => line).filter((l) => l.level === 'error')

describe('commute alerts', () => {
  it('go out half an hour before leaving, on the clock of Karachi', async () => {
    expect(new Date(karachi(7)).getHours()).not.toBe(7)
    await world()
    s.at(karachi(6))
    await commuteAlerts(s.deps)
    // A commute that was just saved only gets its time. The roads are not opened for that.
    expect((await saved()).nextDueAt).toBe(karachi(7))
    expect([await alerts(), roadsOpened()]).toEqual([[], false])
    s.at(karachi(6, 59))
    await commuteAlerts(s.deps)
    expect(await alerts()).toEqual([])
    s.at(karachi(7))
    await commuteAlerts(s.deps)
    expect(errors()).toEqual([])
    const [alert] = await alerts()
    expect(alert).toMatchObject({ recipientId: 'ayesha', commuteId: 'c1', title: 'To work: your usual way is under water', read: false, createdAt: karachi(7) })
    expect(alert!.body).toContain('too deep for a car')
    expect(await saved()).toMatchObject({ lastAlertAt: karachi(7), nextDueAt: karachi(7, 0, 5) })
    expect(s.events).toMatchObject([{ to: ['citizen:ayesha'], event: { type: 'notification' } }])
    expect(sent).toHaveBeenCalledTimes(1)
    const [to, payload, options] = sent.mock.calls[0]!
    expect(to).toEqual({ endpoint: 'https://fcm.googleapis.com/fcm/send/one', keys })
    expect(JSON.parse(payload as string)).toEqual({ title: alert!.title, body: alert!.body, url: '/citizen/commute', tag: 'commute-c1' })
    expect(options).toMatchObject({ TTL: 1800, vapidDetails: { subject: vapid.VAPID_SUBJECT } })
  })

  it('go out once, when the job runs twice or two servers run at once', async () => {
    await world()
    s.at(karachi(7, 5))
    await Promise.all([commuteAlerts(s.deps), commuteAlerts(s.deps)])
    await commuteAlerts(s.deps)
    expect([(await alerts()).length, sent.mock.calls.length]).toEqual([1, 1])
    await s.deps.on('commutes').updateOne({ _id: 'c1' }, { $set: { lastAlertAt: null, nextDueAt: null } })
    await s.deps.on('notifications').deleteMany({})
    const turns = await Promise.all([runJob(s.deps, 'commutes', MIN, commuteAlerts), runJob(s.deps, 'commutes', MIN, commuteAlerts)])
    expect(turns.sort()).toEqual([false, true])
    expect(await alerts()).toHaveLength(1)
    // Not yet due again, then due again.
    expect(await runJob(s.deps, 'commutes', MIN, commuteAlerts)).toBe(false)
    s.at(karachi(7, 6))
    expect(await runJob(s.deps, 'commutes', MIN, commuteAlerts)).toBe(true)
    expect(await alerts()).toHaveLength(1)
  })

  it('go out once after a crash, before or after saving', async () => {
    await world()
    s.at(karachi(7))
    // A crash while saving: nothing is kept, so the next run does it all.
    await s.deps.db.createCollection('notifications').catch(() => undefined)
    await s.deps.db.command({ collMod: 'notifications', validator: { never: { $exists: true } } })
    await commuteAlerts(s.deps)
    expect([await alerts(), (await saved()).lastAlertAt, sent.mock.calls.length, errors().length]).toEqual([[], null, 0, 1])
    await s.deps.db.command({ collMod: 'notifications', validator: {} })
    // A crash after saving, while telling: the alert is there and is not made again.
    const publish = s.deps.publish
    s.deps.publish = () => { throw new Error('gone') }
    await commuteAlerts(s.deps)
    s.deps.publish = publish
    await commuteAlerts(s.deps)
    expect(await alerts()).toHaveLength(1)
    expect(sent.mock.calls.length).toBeLessThanOrEqual(1)
  })

  it('come again for the next departure', async () => {
    await world()
    for (const day of [4, 5]) {
      s.at(karachi(7, 0, day))
      await commuteAlerts(s.deps)
    }
    expect(await alerts()).toHaveLength(2)
  })

  it('stay away when they are off, the way is clear, or the account is paused or gone', async () => {
    await s.deps.on('citizens').insertMany([citizen('paused', { suspension: { until: null, reason: 'x', at: 1 } })])
    await world(80, commute('off', {}, { on: false }), commute('paused', { ownerId: 'paused' }), commute('gone', { ownerId: 'nobody' }))
    s.at(karachi(7))
    await commuteAlerts(s.deps)
    expect([await alerts(), errors()]).toEqual([[], []])
    for (const id of ['off', 'paused', 'gone']) expect((await saved(id)).nextDueAt).toBe(karachi(7, 0, 5))
    await s.deps.on('signals').deleteMany({})
    await s.deps.on('commutes').insertOne(commute('clear'))
    await commuteAlerts(s.deps)
    expect(await alerts()).toEqual([])
    // Looked at again while the half hour lasts, because water can rise.
    expect((await saved('clear')).nextDueAt).toBe(karachi(7, 5))
    await s.deps.on('signals').insertOne(flood(80))
    s.at(karachi(7, 5))
    await commuteAlerts(s.deps)
    expect(await alerts()).toMatchObject([{ commuteId: 'clear' }])
  })

  it('stay away when an administrator has switched commute alerts off', async () => {
    await world()
    await s.deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, alerts: { ...defaultSettings.alerts, commute: false } }, changedBy: 'x', at: 1 })
    s.at(karachi(7))
    await commuteAlerts(s.deps)
    expect([await alerts(), sent.mock.calls.length]).toEqual([[], 0])
  })

  it('follow the water limit an administrator set, without changing the shared one', async () => {
    await world(25, commute('c1', {}, { water: false, reports: false, delay: 30 }))
    s.at(karachi(7))
    await commuteAlerts(s.deps)
    expect(await alerts()).toEqual([])
    await s.deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: { ...defaultRules, wade: { ...defaultRules.wade, car: 15 } }, settings: defaultSettings, changedBy: 'x', at: 1 })
    s.at(karachi(7, 5))
    await commuteAlerts(s.deps)
    expect(await alerts()).toMatchObject([{ title: 'To work: your usual way is under water' }])
    expect(modeRules.car.wadeCm).toBe(30)
  })

  it('follow a road notice that is up, and an open public report', async () => {
    await world(null, commute('c1', {}, { delay: 30 }))
    const [lat, lng] = office.position
    await s.deps.on('reports').insertOne({ _id: 'KHI-1', title: 'Open manhole by the office', category: 'safety', severity: 'critical', status: 'submitted', visibility: 'held', position: [lat, lng] } as ReportDoc)
    s.at(karachi(7))
    await commuteAlerts(s.deps)
    expect(await alerts()).toEqual([])
    await s.deps.on('reports').updateOne({ _id: 'KHI-1' }, { $set: { visibility: 'public' } })
    s.at(karachi(7, 5))
    await commuteAlerts(s.deps)
    expect(await alerts()).toMatchObject([{ title: 'To work: a problem on your way' }])
  })
})

describe('the words of an alert', () => {
  it('are those the website writes, for every reason and way of travelling', async () => {
    // Not imported at the top: that file reaches the website's icons, which the server's type check cannot compile.
    const { commuteAlert } = await vi.importActual<{ commuteAlert: (c: Commute, check: CommuteCheck, now: number) => { title: string; body: string } | null }>('@/data/commuteAlerts')
    const hazard = (kind: RouteHazard['kind'], title: string, depthCm?: number): RouteHazard => ({ id: title, kind, level: 'high', title, at: office.position, atMinute: 1, adds: depthCm ?? 4, depthCm, blocks: false })
    const way = (passable: boolean, hazards: RouteHazard[], via: string[] = []) => ({ id: 'r', by: 'car' as const, path: [], km: 5, minutes: 42, usualMinutes: 30, via, stretches: [], hazards, steps: [], passable, tags: [] })
    const water = hazard('water', 'Drigh Road, under the bridge', 40)
    const usual = [
      way(false, [hazard('water', 'Shahrah-e-Faisal and the underpass', 20), water]),
      way(true, [water]),
      way(true, [hazard('traffic', 'University Road, near NIPA')]),
      way(true, []),
      way(true, [hazard('report', 'Open manhole')]),
    ]
    const titles = new Set<string>()
    for (const by of travelModes) for (const on of [true, false]) for (const own of usual) for (const passable of [true, false]) for (const better of [null, way(passable, [], ['Sharea Faisal']), way(passable, [])]) for (const delay of [0, 25]) {
      const mine: Commute = { ...commute('c'), id: 'c', by, alerts: { on, delay: 10, water: true, reports: true } }
      const check: CommuteCheck = { commuteId: 'c', leaveIn: 0, usual: own, best: better ?? way(passable, []), usualMinutes: 30, delay, level: 'high', better, checkedAt: 1 }
      const theirs = commuteAlert(mine, check, 1)
      expect(alertWords(mine, check)).toEqual(theirs && { title: theirs.title, body: theirs.body })
      if (theirs) titles.add(theirs.title)
    }
    // Every reason was met, so none went unchecked.
    expect([...titles].sort()).toEqual(['To work: a problem on your way', 'To work: leave 25 minutes early', 'To work: water on your way', 'To work: your usual way is under water'])
  })
})

describe('the runner', () => {
  it('keeps the other jobs going when one throws, and stops when told', async () => {
    let [good, bad] = [0, 0]
    const stop = startJobs(s.deps, [
      { name: 'bad', every: 20, work: async () => { bad++; throw Object.assign(new Error('secret@example.com'), { code: 7 }) } },
      { name: 'good', every: 20, work: async () => { good++ } },
    ], { first: 1, look: 10 })
    await expect.poll(() => good >= 3 && bad >= 2, { timeout: 8000 }).toBe(true)
    stop()
    await new Promise((done) => setTimeout(done, 100))
    const after = good
    await new Promise((done) => setTimeout(done, 100))
    expect(good).toBe(after)
    expect(errors()[0]).toMatchObject({ job: 'bad', code: 7 })
    expect(JSON.stringify(s.log.mock.calls)).not.toContain('secret@example.com')
  })
  it('never overlaps a job with itself', async () => {
    let [running, most, runs] = [0, 0, 0]
    const stop = startJobs(s.deps, [{ name: 'slow', every: 1, work: async () => { most = Math.max(most, ++running); await new Promise((done) => setTimeout(done, 40)); running--; runs++ } }], { first: 1, look: 1 })
    await expect.poll(() => runs, { timeout: 8000 }).toBeGreaterThanOrEqual(3)
    stop()
    expect(most).toBe(1)
  })
  it('has every job the plan asks for', () => {
    expect(jobs.map((j) => [j.name, j.every / MIN])).toEqual([['commutes', 1], ['score', 10], ['uploads', 60], ['journeys', 60], ['notices', 60], ['reminders', 60], ['audit', 360], ['seal', 1440]])
  })
})

describe('the daily score', () => {
  it('is written once, for the day that ended, as things stood then', async () => {
    await s.deps.on('districts').insertMany(districts.map(({ id, name, label, ring }) => ({ _id: id, name, label, ring, border: toArea(ring) })))
    const report = (id: string, more: Partial<ReportDoc>) => ({ _id: id, visibility: 'public', severity: 'critical', position: office.position, location: toPoint(office.position), createdAt: karachi(10, 0, 3), status: 'submitted', history: [{ id: `${id}-1`, status: 'submitted', at: karachi(10, 0, 3), by: 'citizen' }], ...more }) as ReportDoc
    await s.deps.on('reports').insertMany([
      // Open all of yesterday, and rejected this morning: yesterday it still counted.
      report('KHI-1', { status: 'rejected', history: [{ id: 'a', status: 'submitted', at: karachi(10, 0, 3), by: 'citizen' }, { id: 'b', status: 'rejected', at: karachi(1), by: 'official' }] }),
      report('KHI-2', { createdAt: karachi(0, 30) }),
      report('KHI-3', { visibility: 'held' }),
    ])
    s.at(karachi(0, 40))
    await Promise.all([dailyScore(s.deps), dailyScore(s.deps)])
    const [day, ...others] = await s.deps.on('pulseDays').find().toArray()
    expect(others).toEqual([])
    expect(day).toMatchObject({ _id: '2027-01-03', at: karachi(0) - 1 })
    // One critical report, and late by then: 100 less 12 less 3.
    expect(Math.min(...Object.values(day!.scores))).toBe(85)
    await s.deps.on('reports').deleteMany({})
    s.at(karachi(23))
    await dailyScore(s.deps)
    expect(await s.deps.on('pulseDays').countDocuments()).toBe(1)
    expect((await s.deps.on('pulseDays').findOne())!.scores).toEqual(day!.scores)
    // The server slept through the 5th. It stays missing.
    s.at(karachi(3, 0, 7))
    await dailyScore(s.deps)
    expect((await s.deps.on('pulseDays').find().sort({ at: 1 }).toArray()).map((d) => d._id)).toEqual(['2027-01-03', '2027-01-06'])
  })
})

describe('tidying', () => {
  const resolvedAt = karachi(9)
  const repair = () => ({ _id: 'KHI-2045', title: 'Burst pipe', departmentId: 'kwsc', authorId: 'ayesha', status: 'resolved', visibility: 'public', history: [{ id: 'r', status: 'resolved', at: resolvedAt, by: 'official' }] }) as ReportDoc
  const setUp = async () => {
    await s.deps.on('citizens').insertOne(citizen('ayesha'))
    await s.deps.on('departments').insertOne({ _id: 'kwsc', name: 'Water', shortName: 'KWSC', remit: '' })
    await s.deps.on('reports').insertOne(repair())
  }
  const told = () => s.deps.on('notifications').find().toArray()

  it('asks once for an answer about a repair that has waited two days', async () => {
    await setUp()
    s.at(resolvedAt + 2 * DAY)
    await remindAboutRepairs(s.deps)
    expect(await told()).toEqual([])
    s.at(resolvedAt + 2 * DAY + MIN)
    await Promise.all([remindAboutRepairs(s.deps), remindAboutRepairs(s.deps)])
    s.at(resolvedAt + 9 * DAY)
    await remindAboutRepairs(s.deps)
    expect(await told()).toMatchObject([{ recipientId: 'ayesha', kind: 'status', reportId: 'KHI-2045', title: 'KWSC is waiting for your answer', body: 'Burst pipe. Is it fixed?' }])
    expect(await s.deps.on('workOrders').find().toArray()).toMatchObject([{ _id: 'WO-2045', reportId: 'KHI-2045', departmentId: 'kwsc', remindedAt: resolvedAt + 2 * DAY + MIN, log: [] }])
  })
  it('does not ask again when the desk already has, and asks again after a second repair', async () => {
    await setUp()
    await s.deps.on('workOrders').insertOne({ _id: 'WO-2045', reportId: 'KHI-2045', departmentId: 'kwsc', officerId: 'o1', plannedFor: null, instructions: 'Keep', createdAt: 1, done: [], log: [], remindedAt: resolvedAt + HOUR })
    s.at(resolvedAt + 3 * DAY)
    await remindAboutRepairs(s.deps)
    expect(await told()).toEqual([])
    await s.deps.on('reports').updateOne({ _id: 'KHI-2045' }, { $push: { history: { id: 'r2', status: 'resolved', at: resolvedAt + 4 * DAY, by: 'official' } } })
    s.at(resolvedAt + 7 * DAY)
    await remindAboutRepairs(s.deps)
    expect(await told()).toHaveLength(1)
    expect(await s.deps.on('workOrders').findOne()).toMatchObject({ officerId: 'o1', instructions: 'Keep', remindedAt: resolvedAt + 7 * DAY })
  })
  it('takes down the road notice of a report that is dealt with', async () => {
    await setUp()
    await s.deps.on('reports').insertOne({ ...repair(), _id: 'KHI-2046', status: 'in_progress' })
    const notice = (reportId: string) => ({ _id: `notice-${reportId}`, kind: 'road' as const, title: 'Road', area: 'Saddar', at: office.position, note: '', updatedAt: 1, reportIds: [reportId], path: [home.position, office.position], hazard: 'closed' as const, until: 'Tonight', departmentId: 'kwsc' as const, takenDownAt: null })
    await s.deps.on('roadNotices').insertMany([notice('KHI-2045'), notice('KHI-2046'), notice('KHI-0000')])
    s.at(karachi(12))
    await takeDownNotices(s.deps)
    expect((await s.deps.on('roadNotices').find({ takenDownAt: null }).toArray()).map((n) => n._id)).toEqual(['notice-KHI-2046'])
    expect(s.events).toEqual([{ to: ['public'], event: { type: 'changed', what: 'city' } }])
  })
  it('forgets unused uploads through the photo module', async () => {
    await s.deps.on('media').insertOne({ _id: 'm1', ownerId: 'ayesha', ownerKind: 'citizen', kind: 'image', state: 'ready', bytes: 1, reportId: null, at: karachi(9, 0, 1) })
    s.at(karachi(9))
    await sweepUploads(s.deps)
    expect(await s.deps.on('media').countDocuments()).toBe(0)
  })
  it('forgets journeys older than the time now set, through the travel module', async () => {
    const journey = (_id: string, startedAt: number) => ({ _id, ownerId: 'ayesha', from: home, to: office, by: 'car' as const, startedAt, minutes: 30, expected: 30, usualWay: 30, km: 10, via: [], avoided: [], expiresAt: new Date(startedAt + 365 * DAY) })
    await s.deps.on('journeys').insertMany([journey('old', karachi(9) - 31 * DAY), journey('new', karachi(9) - 29 * DAY)])
    await s.deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, journeyDays: 30 }, changedBy: 'x', at: 1 })
    s.at(karachi(9))
    await forgetJourneys(s.deps)
    expect((await s.deps.on('journeys').find().toArray()).map((j) => j._id)).toEqual(['new'])
  })
  it('says when the audit log is broken, and copies the newest seal out', async () => {
    const entry = { area: 'platform' as const, action: 'Did', target: { kind: 'rules' as const, id: 'r', label: 'Rules' } }
    for (let i = 0; i < 3; i++) await s.deps.together((session) => record(s.deps, session, { id: 'a', name: 'A' }, entry))
    await checkAudit(s.deps)
    expect(errors()).toEqual([])
    await keepSeal(s.deps)
    const last = (await s.deps.on('auditLog').findOne({ number: 3 }))!
    expect(s.log).toHaveBeenLastCalledWith({ level: 'info', job: 'audit', message: 'Newest audit seal', number: 3, seal: last.seal })
    await s.deps.on('auditLog').updateOne({ number: 2 }, { $set: { action: 'Did not' } })
    await checkAudit(s.deps)
    expect(errors()).toMatchObject([{ job: 'audit', number: 2 }])
  })
})

describe('push', () => {
  const subscribe = (endpoint: string) => ({ endpoint, keys })
  const mine = async (citizenId = 'ayesha') => (await s.deps.on('pushSubscriptions').find({ citizenId }).sort({ at: 1 }).toArray()).map((p) => p.endpoint.split('/').pop())

  it('takes an address only from a known push service over https', () => {
    for (const good of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://wns2-par02p.notify.windows.com/w/?token=abc', 'https://web.push.apple.com/abc']) expect(pushAddress(good)).toBe(good)
    for (const bad of [
      'http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://[::1]/x', 'https://169.254.169.254/latest/meta-data', 'https://localhost/x', 'https://evil.example/x',
      'https://fcm.googleapis.com.evil.example/x', 'https://evilfcm.googleapis.com/x', 'https://notify.windows.com.evil.example/x', 'https://fcm.googleapis.com:8443/x', 'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com@10.0.0.1/x', 'not an address',
    ]) expect(pushAddress(bad), bad).toBeNull()
  })

  it('keeps at most five browsers for each person, and lets them leave', async () => {
    await s.deps.on('citizens').insertMany([citizen('ayesha'), citizen('bilal'), citizen('paused', { suspension: { until: null, reason: 'x', at: 1 } })])
    expect((await s.guest.get('/push/key')).body).toEqual({ key: 'public' })
    expect((await s.guest.post('/me/push', subscribe('https://fcm.googleapis.com/a'))).status).toBe(401)
    expect((await (await s.citizen('paused')).post('/me/push', subscribe('https://fcm.googleapis.com/a'))).status).toBe(403)
    const ayesha = await s.citizen('ayesha')
    for (const bad of [subscribe('https://192.168.1.1/a'), subscribe('http://fcm.googleapis.com/a'), { endpoint: 'https://fcm.googleapis.com/a', keys: { ...keys, auth: 'short' } }, { ...subscribe('https://fcm.googleapis.com/a'), citizenId: 'bilal' }]) {
      expect((await ayesha.post('/me/push', bad)).status).toBe(400)
    }
    const start = Date.now()
    for (let i = 1; i <= 6; i++) {
      s.at(start + i)
      expect((await ayesha.post('/me/push', subscribe(`https://fcm.googleapis.com/d${i}`))).status).toBe(204)
    }
    await ayesha.post('/me/push', subscribe('https://fcm.googleapis.com/d6'))
    expect(await mine()).toEqual(['d2', 'd3', 'd4', 'd5', 'd6'])
    // The same browser, now signed in as someone else.
    const bilal = await s.citizen('bilal')
    await bilal.post('/me/push', subscribe('https://fcm.googleapis.com/d6'))
    expect([await mine(), await mine('bilal')]).toEqual([['d2', 'd3', 'd4', 'd5'], ['d6']])
    const leave = (cookie: string, body: object) => fetch(`${s.url}/api/v1/me/push`, { method: 'DELETE', headers: { cookie, 'x-citypulse': '1', origin: 'http://localhost:5180', 'content-type': 'application/json' }, body: JSON.stringify(body) })
    // Nobody removes another person's.
    expect((await leave(ayesha.cookie(), { endpoint: 'https://fcm.googleapis.com/d6' })).status).toBe(204)
    expect(await mine('bilal')).toEqual(['d6'])
    await leave(ayesha.cookie(), { endpoint: 'https://fcm.googleapis.com/d2' })
    expect(await mine()).toEqual(['d3', 'd4', 'd5'])
    expect((await ayesha.delete('/me/push')).status).toBe(204)
    expect(await mine()).toEqual([])
  })

  it('forgets a browser that is gone, keeps one that only failed, and never throws', async () => {
    await s.deps.on('pushSubscriptions').insertMany(['ok', 'gone', 'missing', 'busy'].map((name, at) => ({ _id: name, citizenId: 'ayesha', endpoint: `https://fcm.googleapis.com/${name}`, keys, at })))
    const answers: Record<string, number> = { gone: 410, missing: 404, busy: 500 }
    sent.mockImplementation(async ({ endpoint }) => {
      const statusCode = answers[endpoint.split('/').pop()!]
      if (statusCode) throw Object.assign(new Error(`refused ${endpoint}`), { statusCode })
      return { statusCode: 201, body: '', headers: {} }
    })
    await expect(pushTo(s.deps, 'ayesha', { title: 'T', body: 'B' })).resolves.toBeUndefined()
    expect((await mine()).sort()).toEqual(['busy', 'ok'])
    expect(JSON.stringify(s.log.mock.calls)).not.toContain('googleapis')
    await expect(pushTo({ ...s.deps, on: () => { throw new Error('database gone') } }, 'ayesha', { title: 'T', body: 'B' })).resolves.toBeUndefined()
  })

  it('does nothing without keys', async () => {
    await s.deps.on('pushSubscriptions').insertOne({ _id: 'p', citizenId: 'ayesha', endpoint: 'https://fcm.googleapis.com/a', keys, at: 1 })
    await pushTo({ ...s.deps, config: { ...s.deps.config, VAPID_PRIVATE_KEY: undefined } }, 'ayesha', { title: 'T', body: 'B' })
    expect(sent).not.toHaveBeenCalled()
  })
})

describe('turning alerts on in the website', () => {
  const browser = (permission: NotificationPermission) => {
    const register = vi.fn(async () => undefined)
    const subscribe = vi.fn(async () => ({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/a', keys, expirationTime: null }) }))
    const requests: [string, string, unknown][] = []
    vi.stubGlobal('window', { PushManager: 1, Notification: 1 })
    vi.stubGlobal('Notification', { requestPermission: vi.fn(async () => permission) })
    vi.stubGlobal('navigator', { serviceWorker: { register, ready: Promise.resolve({ pushManager: { subscribe } }) } })
    vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
      requests.push([init.method!, path, init.body && JSON.parse(init.body as string)])
      return new Response(path.endsWith('/push/key') ? '{"key":"public"}' : '', { status: 200 })
    }))
    return { register, subscribe, requests }
  }
  const load = async (mode: string) => {
    vi.stubEnv('VITE_DATA_MODE', mode)
    return import('@/lib/push')
  }
  const restore = () => { vi.unstubAllGlobals(); vi.unstubAllEnvs() }

  it('does nothing in the demo, or when permission is refused', async () => {
    try {
      const b = browser('denied')
      expect(await (await load('demo')).turnOnPush()).toBe('unavailable')
      expect(await (await load('live')).turnOnPush()).toBe('refused')
      expect([b.register.mock.calls, b.requests]).toEqual([[], []])
    } finally { restore() }
  })
  it('registers the worker and tells the server, once allowed', async () => {
    try {
      const b = browser('granted')
      expect(await (await load('live')).turnOnPush()).toBe('on')
      expect(b.register).toHaveBeenCalledWith('/sw.js')
      expect(b.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: 'public' })
      expect(b.requests).toEqual([['GET', '/api/v1/push/key', undefined], ['POST', '/api/v1/me/push', { endpoint: 'https://fcm.googleapis.com/a', keys }]])
    } finally { restore() }
  })
})
