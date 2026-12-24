import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { checklists, mayCloseRoads } from '@/config/work'
import { ServerRefusal } from '@/data/live/http'
import { mayMove, newOrder, type WorkNote, type WorkOrder } from '@/domain/operations'
import { recordOf, type JobRecord } from '@/domain/performance'
import { disputeReasons, statusOrder } from '@/domain/report'
import type { DepartmentId, MediaAsset, Report, ReportStatus, StatusEvent } from '@/domain/types'
import { out } from '../src/core/db'
import type { CitizenDoc, ReportDoc, StaffDoc } from '../src/core/docs'
import { toPoint } from '../src/core/geo'
import { openServer, type Browser } from './harness'

let s: Awaited<ReturnType<typeof openServer>>
let imran: Browser, sara: Browser, kmc: Browser, waste: Browser, admin: Browser, ayesha: Browser, gone: Browser

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOTE = 'A crew has been told and is on its way.'
const PLACE: [number, number] = [24.92, 67.09]

const citizen = (id: string, more: Partial<CitizenDoc> = {}): CitizenDoc => ({ _id: id, name: `Name ${id}`, bio: '', homeArea: 'Lyari', followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 5, ...more })
const official = (id: string, name: string, departmentId: DepartmentId | null, more: Partial<StaffDoc> = {}): StaffDoc => ({ _id: id, staffNo: `NO-${id}`, name, title: 'Desk', role: 'official', departmentId, zoneId: null, workEmail: `${id}@example.org`, powers: [], revokedAt: null, ...more })
const officer = (id: string, name: string, departmentId: DepartmentId, onShift = true) => ({ _id: id, name, post: 'Crew lead', departmentId, zoneId: `${departmentId}-east`, skills: ['water' as const], capacity: 3, onShift, at: PLACE, location: toPoint(PLACE) })

let number = 3000
/** A report that is already where the test needs it. */
async function report(status: ReportStatus = 'submitted', more: Partial<ReportDoc> = {}): Promise<ReportDoc> {
  const at = s.deps.now() - 5 * HOUR
  const doc: ReportDoc = {
    _id: `KHI-${++number}`, title: 'Burst line', body: 'Water everywhere', area: 'Gulshan', place: 'Block 7', position: PLACE, location: toPoint(PLACE), districtId: 'east', category: 'water', severity: 'high', status, departmentId: 'kwsc', authorId: 'ayesha',
    createdAt: at, media: [], confirmCount: 0, followerCount: 1, visibility: 'public', version: 1,
    history: [{ id: 'first', status: 'submitted', at, by: 'citizen' }, ...(status === 'submitted' ? [] : [{ id: 'second', status, at: at + HOUR, by: status === 'confirmed' ? 'citizen' : 'kwsc' } as StatusEvent])], ...more,
  }
  await s.deps.on('reports').insertOne(doc)
  await s.deps.on('engagements').insertOne({ _id: randomUUID(), citizenId: 'bilal', action: 'follow', targetId: doc._id, at })
  return doc
}
const stored = async (id: string) => (await s.deps.on('reports').findOne({ _id: id }))!
const orderOf = async (reportId: string, departmentId: DepartmentId = 'kwsc') => s.deps.on('workOrders').findOne({ reportId, departmentId })
const lastOf = (r: Pick<Report, 'history'>) => r.history.at(-1)!.id
/** A photo that was uploaded and checked, but not used yet. */
async function photo(ownerId = 'imran'): Promise<MediaAsset> {
  const id = randomUUID()
  await s.deps.on('media').insertOne({ _id: id, ownerId, ownerKind: 'staff', kind: 'image', state: 'ready', bytes: 9, width: 4, height: 3, reportId: null, at: 1 })
  return { id, kind: 'image', source: 'upload', fileKey: id, alt: 'After' }
}
const plan = (officerId = 'sajid') => ({ officerId, plannedFor: s.deps.now() + HOUR, instructions: 'Bring a clamp set.' })
const move = async (who: Browser, id: string, status: ReportStatus, more: Record<string, unknown> = {}) => who.post(`/reports/${id}/moves`, { after: lastOf(await stored(id)), status, note: NOTE, ...more })

beforeAll(async () => {
  s = await openServer()
  const { deps } = s
  await deps.on('citizens').insertMany([citizen('ayesha', { hideName: true }), citizen('bilal'), citizen('zara', { alerts: { replies: true, statusChanges: false, areaAlerts: true } })])
  await deps.on('staff').insertMany([
    official('imran', 'Imran Qureshi', 'kwsc'), official('sara', 'Sara Khan', 'kwsc'), official('kamal', 'Kamal', 'kmc'), official('wali', 'Wali', 'sswmb'),
    official('ada', 'Ada', null, { role: 'admin', powers: ['people.manage', 'moderation.review', 'platform.configure', 'city.analytics'] }), official('gone', 'Gone', 'kwsc', { revokedAt: 5 }),
  ])
  await deps.on('departments').insertMany([['kwsc', 'KWSC'], ['kmc', 'KMC'], ['sswmb', 'SSWMB']].map(([_id, shortName]) => ({ _id: _id!, name: shortName!, shortName: shortName!, remit: '' })))
  await deps.on('officers').insertMany([officer('sajid', 'Sajid Mengal', 'kwsc'), officer('noor', 'Noor Jokhio', 'kwsc'), officer('off', 'Faisal Rind', 'kwsc', false), officer('zubair', 'Zubair', 'kmc')])
  await deps.on('zones').insertMany([{ _id: 'kwsc-east', departmentId: 'kwsc', name: 'East', districts: ['east', 'malir'] }, { _id: 'kmc-east', departmentId: 'kmc', name: 'East', districts: ['east'] }])
  ;[imran, sara, kmc, waste, admin, gone] = await Promise.all(['imran', 'sara', 'kamal', 'wali', 'ada', 'gone'].map(s.staff)) as [Browser, Browser, Browser, Browser, Browser, Browser]
  ayesha = await s.citizen('ayesha')
})
afterAll(() => s?.close())
beforeEach(() => { s.events.length = 0 })

describe('a step of a report', () => {
  it('is allowed or refused for every pair of statuses exactly as the rules say', async () => {
    for (const from of statusOrder) {
      for (const to of statusOrder) {
        const { _id } = await report(from)
        const res = await move(imran, _id, to, { ...(to === 'under_review' && { passedTo: 'kmc' }), ...(to === 'resolved' && { media: [await photo()] }) })
        expect(res.status, `${from} to ${to}`).toBe(mayMove(from, to) ? 200 : 409)
        const after = await stored(_id)
        expect([after.status, after.version], `${from} to ${to}`).toEqual(mayMove(from, to) ? [to, 2] : [from, 1])
      }
    }
  })
  it('can be followed from accepted to agreed, sent back once and started again', async () => {
    const { _id } = await report()
    const accepted = await move(imran, _id, 'assigned', { plan: plan() })
    expect(accepted.body.report).toMatchObject({ id: _id, status: 'assigned' })
    // The person hides their name, so not even their department gets their id.
    expect(accepted.body.report.authorId).toMatch(/^hidden-/)
    expect(accepted.body.order).toMatchObject({ id: _id.replace('KHI', 'WO'), officerId: 'sajid', instructions: 'Bring a clamp set.', done: [] })
    expect((await move(imran, _id, 'in_progress')).status).toBe(200)
    expect((await imran.patch(`/orders/${_id}`, { steps: { safe: true, valve: true } })).body.order.done).toEqual(['safe', 'valve'])
    const proof = await photo()
    const done = await move(imran, _id, 'resolved', { media: [proof] })
    expect(done.body.order.done).toEqual(checklists.water.map((x) => x.id))
    expect(done.body.report.history.at(-1).media).toMatchObject([{ fileKey: proof.id }])
    expect((await s.deps.on('media').findOne({ _id: proof.id }))!.reportId).toBe(_id)

    const answer = (event: Partial<StatusEvent>) => s.deps.on('reports').updateOne({ _id }, { $set: { status: event.status! }, $push: { history: { id: randomUUID(), at: s.deps.now(), by: 'citizen', ...event } as StatusEvent }, $inc: { version: 1 } })
    await answer({ status: 'assigned', note: `${disputeReasons[0]}.` })
    // Nobody can be sent quietly. The public is told that the work starts again.
    expect((await imran.patch(`/orders/${_id}`, plan('noor'))).status).toBe(409)
    s.events.length = 0
    const again = await move(sara, _id, 'assigned', { plan: plan('noor') })
    expect(again.body.order).toMatchObject({ officerId: 'noor', done: [] })
    expect(s.events.find((e) => e.to[0] === 'citizen:ayesha')!.event).toMatchObject({ notification: { title: 'KWSC is sending a crew back' } })
    await move(sara, _id, 'in_progress')
    await move(sara, _id, 'resolved', { media: [await photo('sara')] })
    await answer({ status: 'confirmed' })
    expect((await move(imran, _id, 'in_progress')).status).toBe(409)
    expect((await orderOf(_id))!.log.map((l) => `${l.by}: ${l.body}`)).toEqual([
      'Imran Qureshi: Accepted, and given to Sajid Mengal.', 'Imran Qureshi: Crew is on site.', 'Imran Qureshi: Marked as fixed, with proof.',
      'Sara Khan: Sent back out with Noor Jokhio.', 'Sara Khan: Crew is on site.', 'Sara Khan: Marked as fixed, with proof.',
    ])
  })
  it('tells the author and the followers, in this order and in these rooms', async () => {
    const { _id } = await report()
    await s.deps.on('engagements').insertMany(['ayesha', 'zara'].map((citizenId) => ({ _id: randomUUID(), citizenId, action: 'follow' as const, targetId: _id, at: 1 })))
    await move(imran, _id, 'assigned')
    expect(s.events.map((e) => [e.to[0], e.event.type])).toEqual([['public', 'status'], [`report:${_id}`, 'comment'], ['citizen:ayesha', 'notification'], ['citizen:bilal', 'notification']])
    expect(s.events[1]!.event).toMatchObject({ comment: { authorId: 'kwsc', official: true, body: NOTE } })
    const told = await s.deps.on('notifications').find({ reportId: _id }).toArray()
    // Zara switched these off, and the author is told once although they follow it too.
    expect(told.map((n) => [n.recipientId, n.title]).sort()).toEqual([['ayesha', 'KWSC accepted your report'], ['bilal', 'KWSC accepted a report you follow']])
  })
  it('goes to another department with everything it needs, and stops being ours', async () => {
    const { _id } = await report()
    const pass = (passedTo: string | undefined) => move(imran, _id, 'under_review', { passedTo, note: `Another department owns this. ${'x'.repeat(300)}` })
    expect((await pass('nobody')).status).toBe(400)
    expect((await pass('kwsc')).status).toBe(409)
    expect((await pass(undefined)).status).toBe(409)
    expect((await pass('kmc')).status).toBe(200)
    expect(await stored(_id)).toMatchObject({ departmentId: 'kmc', status: 'under_review' })
    // Whoever still had it open is told what happened. A department that never had it is at the wrong door.
    expect((await move(sara, _id, 'assigned'))).toMatchObject({ status: 409, body: { message: 'Another department has this report now.' } })
    expect((await move(waste, _id, 'assigned')).status).toBe(403)
    const theirs = await move(kmc, _id, 'assigned', { plan: plan('zubair') })
    expect(theirs.body.order).toMatchObject({ departmentId: 'kmc', officerId: 'zubair' })
  })
  it('gives two departments that had the same report an order each', async () => {
    const { _id } = await report()
    await move(imran, _id, 'assigned', { plan: plan() })
    await move(imran, _id, 'under_review', { passedTo: 'kmc' })
    expect((await move(kmc, _id, 'assigned')).status).toBe(200)
    expect([(await orderOf(_id))!.officerId, (await orderOf(_id, 'kmc'))!.officerId]).toEqual(['sajid', null])
  })
  it('needs words, without a private detail', async () => {
    const { _id } = await report()
    expect((await move(imran, _id, 'assigned', { note: 'ok' })).body.message).toContain('Say a little more')
    expect((await move(imran, _id, 'assigned', { note: 'Call Sajid on 0300 1234567 for the time.' })).body).toMatchObject({ code: 'invalid', message: 'Remove the phone number. This is public.' })
    expect((await move(imran, _id, 'rejected', { note: `Already reported. ${'x'.repeat(301)}` })).status).toBe(400)
    expect((await stored(_id)).version).toBe(1)
    expect(s.events).toEqual([])
  })
  it('is never a repair without proof of one’s own', async () => {
    const { _id } = await report('in_progress')
    const finish = async (media?: unknown) => (await move(imran, _id, 'resolved', { media })).status
    expect(await finish()).toBe(400)
    expect(await finish([])).toBe(400)
    expect(await finish([{ id: 'x', kind: 'image', alt: 'Drawn', scene: 'leak', light: 'day', seed: 1 }])).toBe(400)
    expect(await finish(await Promise.all([1, 2, 3, 4].map(() => photo())))).toBe(400)
    expect(await finish([await photo('sara')])).toBe(409)
    expect(await stored(_id)).toMatchObject({ status: 'in_progress', version: 1 })
    expect(await orderOf(_id)).toBeNull()
  })
  it('is taken by one of two officials, and the other is told in plain words', async () => {
    for (let round = 0; round < 5; round++) {
      const { _id } = await report()
      const both = await Promise.all([move(imran, _id, 'assigned', { plan: plan('sajid') }), move(sara, _id, 'assigned', { plan: plan('noor') })])
      expect(both.map((r) => r.status).sort()).toEqual([200, 409])
      expect(both.find((r) => r.status === 409)!.body.message).toBe('This changed while you were looking at it. Open it again.')
      const after = await stored(_id)
      expect([after.history.length, after.version]).toEqual([2, 2])
      expect((await orderOf(_id))!.log).toHaveLength(1)
      expect(await s.deps.on('comments').countDocuments({ reportId: _id })).toBe(1)
    }
  })
  it('happens once when it is sent again', async () => {
    const { _id } = await report()
    const body = { id: randomUUID(), after: 'first', status: 'assigned', note: NOTE, lineId: randomUUID() }
    expect([(await imran.post(`/reports/${_id}/moves`, body)).status, (await imran.post(`/reports/${_id}/moves`, body)).status]).toEqual([200, 200])
    expect((await stored(_id)).history.map((e) => e.id)).toEqual(['first', body.id])
    expect((await orderOf(_id))!.log.map((l) => l.id)).toEqual([body.lineId])
  })
  it('takes nothing about people, times or departments from the request', async () => {
    const { _id } = await report()
    for (const more of [{ by: 'kmc' }, { at: 5 }, { departmentId: 'kmc' }, { followerIds: ['zara'] }]) expect((await move(imran, _id, 'assigned', more)).status).toBe(400)
  })
  it('cannot be taken on a report that is held back', async () => {
    const { _id } = await report('submitted', { visibility: 'held' })
    expect((await move(imran, _id, 'assigned')).status).toBe(404)
  })
})

describe('who may use the desk', () => {
  it('is an official of that department, on every route', async () => {
    const { _id } = await report('assigned')
    const routes: [string, (b: Browser) => Promise<{ status: number }>, number?][] = [
      ['move', (b) => b.post(`/reports/${_id}/moves`, { after: 'second', status: 'in_progress', note: NOTE })],
      ['order', (b) => b.patch(`/orders/${_id}`, { steps: { safe: true } })],
      ['log', (b) => b.post(`/orders/${_id}/log`, { body: 'A line' })],
      ['update', (b) => b.post(`/reports/${_id}/updates`, { body: 'A word for everyone' })],
      ['reminder', (b) => b.post(`/reports/${_id}/reminders`)],
      ['notice', (b) => b.put(`/reports/${_id}/road-notice`, { hazard: 'works', until: 'Tonight', road: 'Rashid Minhas Road', path: [PLACE, [24.921, 67.091]] })],
      ['no notice', (b) => b.delete(`/reports/${_id}/road-notice`)],
      // Someone else's officer is simply not on the list.
      ['officer', (b) => b.patch('/officers/sajid', { onShift: false }), 404],
    ]
    const mine: typeof routes = [['desk', (b) => b.get('/desk')], ['history', (b) => b.get('/desk/history')], ['seen', (b) => b.put('/desk/seen')]]
    for (const [name, call, status = 403] of routes) expect((await call(kmc)).status, `${name}, another department`).toBe(status)
    for (const [name, call] of [...routes, ...mine]) {
      for (const [person, b, status] of [['citizen', ayesha, 403], ['administrator', admin, 403], ['guest', s.guest, 401], ['revoked', gone, 401]] as const) expect((await call(b)).status, `${name}, ${person}`).toBe(status)
    }
    expect((await stored(_id)).version).toBe(1)
    expect(await orderOf(_id)).toBeNull()
    expect(s.events).toEqual([])
  })
  it('sees only its own department', async () => {
    const [ours, theirs] = [await report('assigned'), await report('assigned', { departmentId: 'kmc' })]
    await s.deps.on('reports').updateOne({ _id: ours._id }, { $set: { risk: { danger: 0.7, dangerReasons: ['Deep water'], outlook: 0, outlookReason: null, at: 5, source: 'rules' } } })
    await imran.post(`/orders/${ours._id}/log`, { body: 'Ours' })
    await kmc.post(`/orders/${theirs._id}/log`, { body: 'Theirs' })
    const { body } = await imran.get('/desk')
    expect(new Set(body.officers.map((o: { departmentId: string }) => o.departmentId))).toEqual(new Set(['kwsc']))
    expect(body.officers[0]).not.toHaveProperty('location')
    expect(body.orders[ours._id].log).toMatchObject([{ body: 'Ours', by: 'Imran Qureshi', shared: false }])
    expect(body.orders).not.toHaveProperty(theirs._id)
    expect(body.risks[ours._id]).toMatchObject({ danger: 0.7 })
  })
  it('remembers when each official last looked', async () => {
    expect((await imran.get('/desk')).body.seen).toEqual({})
    const { body } = await imran.put('/desk/seen')
    expect((await imran.get('/desk')).body.seen).toEqual(body.seen)
    expect(Object.keys(body.seen)).toEqual(['kwsc'])
    expect((await sara.get('/desk')).body.seen).toEqual({})
  })
})

describe('a work order', () => {
  it('goes only to someone who can go, and only for accepted work', async () => {
    const [fresh, open] = [await report(), await report('assigned')]
    expect((await imran.patch(`/orders/${fresh._id}`, plan())).body.message).toBe('Accept the report first.')
    const patch = async (body: object) => (await imran.patch(`/orders/${open._id}`, body)).status
    expect(await patch(plan('zubair'))).toBe(400)
    expect(await patch(plan('off'))).toBe(409)
    expect(await patch({ ...plan(), plannedFor: s.deps.now() - 3 * DAY })).toBe(400)
    expect(await patch({ steps: { 'made-up': true } })).toBe(400)
    expect(await patch({ log: [] })).toBe(400)
    expect(await patch({ instructions: 'No officer yet' })).toBe(400)
    expect(await patch(plan())).toBe(200)
    expect(await patch({ instructions: 'Take the long rods.' })).toBe(200)
    expect(await patch(plan('noor'))).toBe(200)
    const order = (await orderOf(open._id))!
    expect(order).toMatchObject({ officerId: 'noor', instructions: 'Bring a clamp set.' })
    expect(order.log.map((l) => l.body)).toEqual(['Given to Sajid Mengal.', 'Changed the visit.', 'Given to Noor Jokhio.'])
  })
  it('keeps every line and every tick when many write at once', async () => {
    const { _id } = await report('in_progress')
    const steps = checklists.water.map((x) => x.id)
    const all = await Promise.all([
      ...Array.from({ length: 6 }, (_, i) => (i % 2 ? imran : sara).post(`/orders/${_id}/log`, { body: `Line ${i}` })),
      ...steps.map((step) => imran.patch(`/orders/${_id}`, { steps: { [step]: true } })),
    ])
    expect(new Set(all.map((r) => r.status))).toEqual(new Set([200, 201]))
    const order = (await orderOf(_id))!
    expect(order.log.map((l) => l.body).sort()).toEqual(Array.from({ length: 6 }, (_, i) => `Line ${i}`))
    expect([...order.done].sort()).toEqual([...steps].sort())
  })
  it('holds a private line that no citizen is ever sent', async () => {
    const { _id } = await report('in_progress')
    const secret = `Ask the guard at 0300 1234567, ${randomUUID()}`
    expect((await imran.post(`/orders/${_id}/log`, { body: secret })).status).toBe(201)
    expect(s.events).toEqual([])
    for (const who of [ayesha, s.guest]) for (const path of [`/reports/${_id}`, `/reports/${_id}/comments`, '/reports', '/desk', '/me/notifications', '/me']) expect(JSON.stringify((await who.get(path)).body)).not.toContain(secret)
    expect(await s.deps.on('comments').countDocuments({ body: secret })).toBe(0)
    expect(JSON.stringify((await imran.get('/desk')).body)).toContain(secret)
  })
  it('knows which officers are working today', async () => {
    expect((await imran.patch('/officers/noor', { onShift: false })).body.officer).toMatchObject({ id: 'noor', onShift: false })
    expect((await imran.patch('/officers/noor', { onShift: true, capacity: 99 })).status).toBe(400)
    await imran.patch('/officers/noor', { onShift: true })
  })
})

describe('words to the public', () => {
  it('stand on the report and in the log, and reach the author and followers once', async () => {
    const { _id } = await report('in_progress')
    const body = { id: randomUUID(), body: 'One lane is open again.', lineId: randomUUID() }
    expect((await imran.post(`/reports/${_id}/updates`, { body: 'Ring 0300-1234567 for news' })).status).toBe(400)
    expect([(await imran.post(`/reports/${_id}/updates`, body)).status, (await imran.post(`/reports/${_id}/updates`, body)).status]).toEqual([201, 201])
    expect((await orderOf(_id))!.log).toMatchObject([{ id: body.lineId, shared: true, body: body.body }])
    expect(s.events.map((e) => [e.to[0], e.event.type])).toEqual([[`report:${_id}`, 'comment'], ['citizen:ayesha', 'notification'], ['citizen:bilal', 'notification']])
    // An id that belongs to another report's comment cannot be used to answer with it, or to change it.
    const other = await report('in_progress')
    expect((await imran.post(`/reports/${other._id}/updates`, body)).status).toBe(409)
  })
  it('ask for an answer once a day, and only while one is awaited', async () => {
    const [open, done] = [await report('in_progress'), await report('resolved')]
    expect((await imran.post(`/reports/${open._id}/reminders`)).status).toBe(409)
    const both = await Promise.all([imran.post(`/reports/${done._id}/reminders`), sara.post(`/reports/${done._id}/reminders`)])
    expect(both.map((r) => r.status).sort()).toEqual([201, 409])
    expect(s.events.map((e) => e.to[0])).toEqual(['citizen:ayesha'])
    s.at(Date.now() + DAY + HOUR)
    // A day later their session has ended, as it should.
    const later = await s.staff('imran')
    expect((await later.post(`/reports/${done._id}/reminders`)).status).toBe(201)
    s.at(null)
  })
})

describe('a road notice', () => {
  const notice = { hazard: 'closed', until: 'Tonight', road: 'Rashid Minhas Road', path: [PLACE, [24.922, 67.092]] }
  it('goes up for open work beside a road, and tells every open map', async () => {
    const { _id } = await report('in_progress')
    const put = async (more: object, who = imran, id = _id) => (await who.put(`/reports/${id}/road-notice`, { ...notice, ...more })).status
    expect(await put({ path: [[24.95, 67.2], [24.96, 67.2]] })).toBe(400)
    expect(await put({ path: [PLACE, [25.9, 67.09]] })).toBe(400)
    expect(await put({ path: [PLACE] })).toBe(400)
    expect(await put({ title: 'Mine' })).toBe(400)
    expect(await put({}, imran, (await report('confirmed'))._id)).toBe(409)
    expect(mayCloseRoads).not.toContain('sswmb')
    expect(await put({}, waste, (await report('assigned', { departmentId: 'sswmb' }))._id)).toBe(403)
    expect(s.events).toEqual([])
    const { status, body } = await imran.put(`/reports/${_id}/road-notice`, notice)
    expect([status, body.notice]).toMatchObject([200, { id: `notice-${_id}`, title: 'Rashid Minhas Road, closed for repairs', shut: true, note: 'KWSC is working here on “Burst line”.' }])
    expect(s.events).toEqual([{ to: ['public'], event: { type: 'changed', what: 'city' } }])
    expect(await put({ hazard: 'works' })).toBe(200)
    expect(await s.deps.on('roadNotices').countDocuments({ reportIds: _id })).toBe(1)
  })
  it('comes down by hand, when the work is done, and when it is somebody else’s', async () => {
    const down = async (id: string) => (await s.deps.on('roadNotices').findOne({ _id: `notice-${id}` }))!.takenDownAt
    const [byHand, fixed, passed] = [await report('in_progress'), await report('in_progress'), await report('assigned')]
    for (const r of [byHand, fixed, passed]) await imran.put(`/reports/${r._id}/road-notice`, notice)
    s.events.length = 0
    expect((await imran.delete(`/reports/${byHand._id}/road-notice`)).status).toBe(204)
    expect((await imran.delete(`/reports/${byHand._id}/road-notice`)).status).toBe(204)
    expect(s.events).toHaveLength(1)
    await move(imran, fixed._id, 'resolved', { media: [await photo()] })
    await move(imran, passed._id, 'under_review', { passedTo: 'kmc' })
    for (const r of [byHand, fixed, passed]) expect(await down(r._id)).toEqual(expect.any(Number))
    expect(s.events.filter((e) => e.event.type === 'changed')).toHaveLength(3)
  })
})

describe('past work', () => {
  it('is counted with the same rule as the screens', async () => {
    const old = await report('confirmed', { createdAt: Date.now() - 100 * DAY, history: [{ id: 'a', status: 'submitted', at: Date.now() - 100 * DAY, by: 'citizen' }] })
    const slow = await report('resolved', { createdAt: Date.now() - 100 * DAY })
    const lost = await report('confirmed', { districtId: null })
    await report('submitted', { visibility: 'held' })
    const { body } = await imran.get<JobRecord[]>('/desk/history')
    const ids = body.map((r) => r.id)
    expect(ids).not.toContain(old._id)
    expect(ids).toEqual(expect.arrayContaining([slow._id, lost._id]))
    const own = await s.deps.on('reports').find({ departmentId: 'kwsc', visibility: 'public', _id: { $ne: old._id } }).toArray()
    expect(ids.sort()).toEqual(own.map((r) => r._id).sort())
    for (const r of own) {
      const order = await orderOf(r._id)
      const expected = recordOf(out(r), order ? out(order) : undefined, r.districtId ? 'kwsc-east' : '', disputeReasons, r.districtId ?? undefined)
      expect(body.find((x) => x.id === r._id)).toEqual(JSON.parse(JSON.stringify(expected)))
    }
  })
})

/* The website's half, talking to this server the way the stores do: one press can make two calls at once. */
describe('the live desk', () => {
  let live: typeof import('@/data/live/desk').desk
  let calls: string[]
  /** What the browser's store has. It is changed first, then sent, and put back when the server refuses. */
  let orders: Record<string, WorkOrder>
  const sendAs = (who: () => Browser) => vi.stubGlobal('fetch', (input: string, init: RequestInit) => {
    calls.push(`${init.method} ${input.replace('/api/v1', '').replace(/KHI-\d+/, ':id')}`)
    return realFetch(`${s.url}${input}`, { ...init, headers: { ...init.headers, origin: 'http://localhost:5180', cookie: who().cookie() } })
  })
  const realFetch = globalThis.fetch
  beforeEach(async () => {
    calls = []
    orders = {}
    // The harness speaks to the server with `fetch` too, with whole addresses.
    vi.resetModules()
    ;({ desk: live } = await import('@/data/live/desk'))
  })
  afterEach(() => vi.unstubAllGlobals())
  /** Runs one press as the website, then hands `fetch` back to the harness. */
  const press = async <T>(run: () => Promise<T>[], who = imran): Promise<PromiseSettledResult<T>[]> => {
    sendAs(() => who)
    try { return await Promise.allSettled(run()) } finally { vi.unstubAllGlobals() }
  }
  const line = (body: string, shared = false): WorkNote => ({ id: randomUUID(), at: Date.now(), by: 'Imran Qureshi', body, shared })
  const seen = async (id: string): Promise<Report> => { const { _id, ...rest } = await stored(id); return { id: _id, ...rest } }
  const save = (r: Report, edit: (o: WorkOrder) => Partial<WorkOrder>) => {
    const current = orders[r.id] ?? newOrder(r, Date.now())
    orders[r.id] = { ...current, ...edit(current) }
    return live.saveOrder(orders[r.id]!)
  }
  const load = () => press(() => [live.loadOperations([]).then((d) => { orders = { ...d.orders }; calls = [] })])
  const step = (status: ReportStatus, media?: MediaAsset[]): StatusEvent => ({ id: randomUUID(), status, at: Date.now(), by: 'kwsc', note: NOTE, media })
  const ok = (results: PromiseSettledResult<unknown>[]) => expect(results.filter((r) => r.status === 'rejected')).toEqual([])

  it('sends a whole job as one request for each press, and both sides end with the same record', async () => {
    const { _id } = await report()
    await load()
    let r = await seen(_id)
    const visit = plan()
    ok(await press(() => [live.moveReport(r, step('assigned'), []), save(r, ({ log }) => ({ createdAt: Date.now(), done: [], ...visit, log: [...log, line('Accepted, and given to Sajid Mengal.')] }))]))
    r = await seen(_id)
    ok(await press(() => [live.moveReport(r, step('in_progress'), []), save(r, ({ log }) => ({ log: [...log, line('Crew is on site.')] }))]))
    ok(await press(() => [save(r, ({ done }) => ({ done: [...done, 'safe'] })), save(r, ({ done }) => ({ done: [...done, 'valve'] })), save(r, ({ done }) => ({ done: done.filter((d) => d !== 'safe') }))]))
    expect((await orderOf(_id))!.done).toEqual(['valve'])
    ok(await press(() => [save(r, ({ log }) => ({ log: [...log, line('Second pump asked for.')] }))]))
    const word = { id: randomUUID(), reportId: _id, authorId: 'kwsc', official: true, body: 'One lane is open.', createdAt: 1, helpfulCount: 0 }
    ok(await press(() => [save(r, ({ log }) => ({ log: [...log, line('One lane is open.', true)] })), live.postUpdate(word, r, [])]))
    r = await seen(_id)
    const proof = await photo()
    ok(await press(() => [live.moveReport(r, step('resolved', [proof]), []), save(r, ({ log }) => ({ done: checklists.water.map((x) => x.id), log: [...log, line('Marked as fixed, with proof.')] }))]))
    r = await seen(_id)
    ok(await press(() => [save(r, ({ log }) => ({ remindedAt: Date.now(), log: [...log, line('Asked the citizen for an answer.')] })), live.remindAuthor(r)]))
    expect(calls).toEqual(['POST /reports/:id/moves', 'POST /reports/:id/moves', 'PATCH /orders/:id', 'POST /orders/:id/log', 'POST /reports/:id/updates', 'POST /reports/:id/moves', 'POST /reports/:id/reminders'])
    const kept = (await orderOf(_id))!
    // The same lines, with the same ids and words, so nothing is doubled after the next load.
    expect(kept.log.map((l) => [l.id, l.body, l.shared])).toEqual(orders[_id]!.log.map((l) => [l.id, l.body, l.shared]))
    expect(kept).toMatchObject({ officerId: 'sajid', done: orders[_id]!.done })
  })
  it('leaves a colleague’s work alone, although it has not seen it', async () => {
    const { _id } = await report('in_progress')
    await imran.patch(`/orders/${_id}`, plan('sajid'))
    await load()
    await sara.patch(`/orders/${_id}`, { ...plan('noor'), steps: { safe: true } })
    await sara.post(`/orders/${_id}/log`, { body: 'From Sara' })
    const r = await seen(_id)
    ok(await press(() => [save(r, ({ done, log }) => ({ done: [...done, 'valve'], log: [...log, line('From Imran')] }))]))
    const order = (await orderOf(_id))!
    expect(order).toMatchObject({ officerId: 'noor', done: ['safe', 'valve'] })
    expect(order.log.map((l) => l.body)).toEqual(['Given to Sajid Mengal.', 'Given to Noor Jokhio.', 'From Sara', 'From Imran'])
  })
  it('sends work back out with the same officer', async () => {
    const { _id } = await report('assigned')
    const visit = plan()
    await imran.patch(`/orders/${_id}`, visit)
    await s.deps.on('reports').updateOne({ _id }, { $push: { history: { id: 'back', status: 'assigned', at: 5, by: 'citizen' } } })
    await load()
    const r = await seen(_id)
    ok(await press(() => [live.moveReport(r, step('assigned'), []), save(r, ({ log }) => ({ ...visit, done: [], log: [...log, line('Sent back out with Sajid Mengal.')] }))]))
    expect(await orderOf(_id)).toMatchObject({ officerId: 'sajid', plannedFor: visit.plannedFor })
    expect(calls).toHaveLength(1)
  })
  it('fails both halves of a press when somebody else was faster, and carries on after it', async () => {
    const { _id } = await report()
    await load()
    const r = await seen(_id)
    await move(sara, _id, 'assigned', { plan: plan('noor') })
    const both = await press(() => [live.moveReport(r, step('assigned'), []), save(r, ({ log }) => ({ ...plan(), log: [...log, line('Accepted.')] }))])
    for (const half of both) expect(half).toMatchObject({ status: 'rejected', reason: { status: 409, message: expect.stringContaining('changed while') } })
    expect(both[0]!.status === 'rejected' && both[0]!.reason instanceof Error).toBe(true)
    expect(ServerRefusal).toBeDefined()
    delete orders[_id]
    ok(await press(() => [save(r, ({ log }) => ({ log: [...log, line('Written afterwards')] }))]))
    const order = (await orderOf(_id))!
    expect([order.officerId, order.log.map((l) => l.body)]).toEqual(['noor', ['Accepted, and given to Noor Jokhio.', 'Written afterwards']])
  })
  it('keeps two quick presses apart and in order', async () => {
    const { _id } = await report()
    await load()
    const r = await seen(_id)
    const [first, second] = [step('assigned'), step('in_progress')]
    ok(await press(() => {
      const accepted = live.moveReport(r, first, [])
      const started = Promise.resolve().then(() => live.moveReport({ ...r, status: 'assigned', history: [...r.history, first] }, second, []))
      return [accepted, started]
    }))
    expect((await stored(_id)).history.map((e) => e.id)).toEqual(['first', first.id, second.id])
  })
  it('compares with the server first when the browser kept an order from before', async () => {
    const { _id } = await report('in_progress')
    await imran.post(`/orders/${_id}/log`, { body: 'Older line' })
    orders = { [_id]: (await imran.get('/desk')).body.orders[_id] }
    const r = await seen(_id)
    ok(await press(() => [save(r, ({ log }) => ({ log: [...log, line('Newer line')] }))]))
    expect((await orderOf(_id))!.log.map((l) => l.body)).toEqual(['Older line', 'Newer line'])
  })
  it('puts up and takes down a notice, changes a shift and says that it looked', async () => {
    const { _id } = await report('in_progress')
    const road = { id: `notice-${_id}`, kind: 'road' as const, hazard: 'works' as const, shut: false, until: 'Tonight', area: 'Gulshan', at: PLACE, path: [PLACE, [24.921, 67.091] as [number, number]], updatedAt: 1, reportIds: [_id], title: 'Rashid Minhas Road, one lane closed for repairs', note: '' }
    ok(await press(() => [live.saveRoadNotice(road)]))
    expect(await s.deps.on('roadNotices').findOne({ _id: road.id })).toMatchObject({ title: road.title, takenDownAt: null })
    ok(await press(() => [live.removeRoadNotice(road.id)]))
    ok(await press(() => [live.saveOfficer({ ...out(officer('noor', 'Noor Jokhio', 'kwsc')), onShift: false }), live.markDeskSeen('kwsc', 5)]))
    expect((await s.deps.on('officers').findOne({ _id: 'noor' }))!.onShift).toBe(false)
    await imran.patch('/officers/noor', { onShift: true })
    const [history] = await press(() => [live.loadHistory()])
    expect(history).toMatchObject({ status: 'fulfilled', value: expect.arrayContaining([expect.objectContaining({ id: _id })]) })
  })
})
