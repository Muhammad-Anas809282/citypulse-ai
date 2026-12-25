import { io } from 'socket.io-client'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Capability } from '@/domain/access'
import { defaultRules, defaultSettings } from '@/domain/platform'
import type { Flag } from '@/domain/types'
import { brokenAt } from '../src/core/audit'
import type { AppealDoc, CitizenDoc, FlagDoc, ReportDoc, StaffDoc, StaffRequestDoc } from '../src/core/docs'
import { toArea, toPoint } from '../src/core/geo'
import { admin as live, adminOffice, WAITS, type Sent } from '@/data/live/admin'
import { openServer, type Browser } from './harness'

const said = vi.hoisted(() => ({ published: [] as string[], read: [] as string[] }))
vi.mock('../src/modules/citizens/publish', () => ({ publishReport: async (_deps: unknown, later: (then: () => void) => void, doc: { _id: string }) => later(() => void said.published.push(doc._id)) }))
vi.mock('../src/modules/ai/index', () => ({
  readRiskOf: async (_deps: unknown, id: string) => void said.read.push(id),
  readReportFor: vi.fn(), triageById: vi.fn(), readCommentFor: vi.fn(),
}))

const NOW = Date.UTC(2026, 11, 25, 9)
const DAY = 86_400_000
const WHY = 'We checked this with the office.'
const all: Capability[] = ['people.manage', 'moderation.review', 'city.analytics', 'platform.configure']

let s: Awaited<ReturnType<typeof openServer>>
/** The first administrator. `omar` is the second, with the same powers, in tests that need one. */
let sana: Browser

const citizen = (id: string, more: Partial<CitizenDoc> = {}): CitizenDoc => ({ _id: id, name: `Name ${id}`, bio: '', homeArea: 'Lyari', followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 5, ...more })
const admin = (id: string, staffNo: string, powers: Capability[]): StaffDoc => ({ _id: id, staffNo, name: `Admin ${id}`, title: 'Office', role: 'admin', departmentId: null, zoneId: null, workEmail: `${id}@citypulse.example`, powers, revokedAt: null })
const official: StaffDoc = { _id: 'imran', staffNo: 'KWSC-1042', name: 'Imran', title: 'Desk', role: 'official', departmentId: 'kwsc', zoneId: 'kwsc-west', workEmail: 'i@kwsc.example', powers: [], revokedAt: null }
const report = (id: string, more: Partial<ReportDoc> = {}): ReportDoc => ({
  _id: id, title: `About ${id}`, body: 'Water on the road', area: 'Lyari', place: 'Main road', position: [24.9, 67.1], location: toPoint([24.9, 67.1]), districtId: 'east', category: 'flooding', severity: 'moderate',
  status: 'submitted', departmentId: 'kwsc', authorId: 'ayesha', createdAt: NOW - DAY, media: [], confirmCount: 0, followerCount: 0, history: [{ id: `${id}-1`, status: 'submitted', at: NOW - DAY, by: 'citizen' }],
  triage: { category: 'flooding', confidence: 0.4, severity: 'moderate', departmentId: 'kwsc', verdict: 'clear', corrected: [] }, visibility: 'public', version: 1, ...more,
})
const held = (id: string) => report(id, { visibility: 'held', triage: { category: 'flooding', confidence: 0.4, severity: 'moderate', departmentId: 'kwsc', verdict: 'review', corrected: [] } })
const refused = (id: string, by = 'kwsc') => report(id, { status: 'rejected', visibility: by === 'moderator' ? 'refused' : 'public', history: [{ id: `${id}-no`, status: 'rejected', at: NOW - 1000, by, note: 'Not enough detail' }] })
const flag = (id: string, kind: Flag['kind'], targetId: string, by = 'bilal'): FlagDoc => ({ _id: id, kind, targetId, by, reason: 'other', at: NOW - 500, state: 'open' })
const appeal = (reportId: string): AppealDoc => ({ _id: `appeal-${reportId}`, reportId, citizenId: 'ayesha', body: 'Please look again at this.', at: NOW - 100, state: 'open', refusalId: `${reportId}-no` })
const request = (id: string, staffNo: string, more: Partial<StaffRequestDoc> = {}): StaffRequestDoc => ({ _id: id, name: 'Mehwish Tanveer', staffNo, email: 'mehwish@kwsc.example', title: 'Day desk', departmentId: 'kwsc', at: NOW - 100, state: 'open', ...more })

const zones = [
  { id: 'kwsc-west', departmentId: 'kwsc', name: 'West', districts: ['west'] }, { id: 'kwsc-east', departmentId: 'kwsc', name: 'East', districts: ['east'] },
  { id: 'kmc-all', departmentId: 'kmc', name: 'All', districts: ['west', 'east'] },
]
const square = (lng: number): [number, number][] => [[24.8, lng], [25, lng], [25, lng + 0.1], [24.8, lng + 0.1]]

beforeAll(async () => { s = await openServer() })
afterAll(async () => { vi.unstubAllGlobals(); await s?.close() })
beforeEach(async () => {
  const { deps } = s
  s.at(NOW)
  s.events.length = said.published.length = said.read.length = 0
  for (const { name } of await deps.db.listCollections().toArray()) await deps.db.collection(name).deleteMany({})
  await deps.on('citizens').insertMany([citizen('ayesha'), citizen('bilal'), citizen('hina', { hideName: true })])
  await deps.on('staff').insertMany([official, admin('sana', 'CP-0001', all)])
  await deps.on('departments').insertMany([{ _id: 'kwsc', name: 'Water and Sewerage', shortName: 'KWSC', remit: 'Water and drains' }, { _id: 'kmc', name: 'Metropolitan Corporation', shortName: 'KMC', remit: 'Roads and lights' }])
  await deps.on('categories').insertMany([{ _id: 'flooding', label: 'Flooding', example: '', departmentId: 'kwsc' }, { _id: 'road', label: 'Road', example: '', departmentId: 'kmc' }])
  await deps.on('districts').insertMany([{ _id: 'west', name: 'West', label: [24.9, 66.9], ring: square(66.9), border: toArea(square(66.9)) }, { _id: 'east', name: 'East', label: [24.9, 67.1], ring: square(67.1), border: toArea(square(67.1)) }])
  await deps.on('zones').insertMany(zones.map(({ id, ...z }) => ({ _id: id, ...z })) as never)
  await deps.on('roster').insertOne({ _id: 'r1', staffNo: 'KWSC-1107', name: 'Mehwish Tanveer', departmentId: 'kwsc' })
  await deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: defaultSettings, changedBy: 'setup', at: 1 })
  sana = await s.staff('sana')
})

const second = async () => {
  await s.deps.on('staff').insertOne(admin('omar', 'CP-0002', all))
  return s.staff('omar')
}
const entries = () => s.deps.on('auditLog').find().sort({ number: 1 }).toArray()
/** One entry exactly, and a chain that holds. */
const oneEntry = async (action: string) => {
  const list = await entries()
  expect(list.map((e) => e.action)).toEqual([action])
  expect(await brokenAt(s.deps)).toBeNull()
  return list[0]!
}
const rulesWith = (points: Partial<typeof defaultRules.points>) => ({ ...defaultRules, points: { ...defaultRules.points, ...points } })
const heavier = rulesWith({ severity: defaultRules.points.severity + 2, people: defaultRules.points.people - 2 })

/* ---------- Who may ---------- */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
const administrator = { staffNo: 'CP-0009', name: 'Nida Khan', title: 'Moderator', workEmail: 'nida@citypulse.example', powers: ['moderation.review'] }
const routes: [Method, string, Capability, unknown?][] = [
  ['get', '/admin/audit', 'platform.configure'], ['get', '/admin/audit/check', 'platform.configure'], ['get', '/admin/roster', 'people.manage'], ['get', '/admin/model-runs', 'city.analytics'],
  ['get', '/admin/history', 'city.analytics'], ['get', '/admin/citizens', 'people.manage'], ['get', '/admin/citizens/bilal/reports', 'people.manage'],
  ['post', '/admin/citizens/hina/reveal', 'people.manage'],
  ['post', '/admin/reports/held/decision', 'moderation.review', { outcome: 'refused', note: WHY }],
  ['post', '/admin/comments/c1/decision', 'moderation.review', { kept: true }],
  ['post', '/admin/appeals/appeal-no/decision', 'moderation.review', { reopened: true, note: WHY }],
  ['post', '/admin/staff-requests/ask/decision', 'people.manage', { approved: true, zoneId: 'kwsc-west' }],
  ['post', '/admin/staff/imran/access', 'people.manage', { allowed: false, note: WHY }],
  ['put', '/admin/staff/other/powers', 'people.manage', { powers: ['moderation.review'] }],
  ['post', '/admin/administrators', 'people.manage', administrator],
  ['post', '/admin/citizens/bilal/suspension', 'people.manage', { days: 7, reason: WHY }],
  ['delete', '/admin/citizens/paused/suspension', 'people.manage'],
  ['post', '/admin/citizens/bilal/message', 'people.manage', { body: WHY }],
  // Before a department is added, which changes the boundaries too.
  ['put', '/admin/zones', 'platform.configure', { zones: zones.map((z) => ({ ...z, name: `${z.name} office` })), version: 0 }],
  ['put', '/admin/departments/kwsc', 'people.manage', { name: 'Water Corporation', shortName: 'KWSC', remit: 'Water and drains' }],
  ['post', '/admin/departments', 'people.manage', { name: 'Parks of Karachi', shortName: 'Parks', remit: 'Trees and parks' }],
  ['post', '/admin/officers', 'people.manage', { name: 'Sajid Mengal', post: 'Pump crew', departmentId: 'kwsc', zoneId: 'kwsc-west', skills: ['flooding'] }],
  ['put', '/admin/rules', 'platform.configure', { rules: heavier, version: 1 }],
  ['patch', '/admin/settings', 'platform.configure', { signUps: false, version: 1 }],
  ['post', '/admin/proposals/waiting/agree', 'people.manage'], ['post', '/admin/proposals/waiting/withdraw', 'people.manage'],
]
const ask = (who: Browser, [method, path, , body]: (typeof routes)[number]) => (method === 'get' || method === 'delete' ? who[method](path) : who[method](path, body))

describe('the health of the platform', () => {
  it('is told to administrators only, without an address or a key', async () => {
    expect((await s.guest.get('/admin/health')).status).toBe(401)
    const { status, body } = await sana.get('/admin/health')
    expect(status).toBe(200)
    expect(body).toEqual({ database: { ok: true, ms: expect.any(Number) }, entries: 0, ai: { model: false, spent: 0, budget: 1 }, mail: 'screen', photos: 'disk', push: false })
  })
})

describe('every route', () => {
  beforeEach(async () => {
    const { deps } = s
    await deps.on('reports').insertMany([held('held'), report('open'), refused('no')])
    await deps.on('comments').insertOne({ _id: 'c1', reportId: 'open', authorId: 'bilal', body: 'Hello', createdAt: NOW, helpfulCount: 0 })
    await deps.on('flags').insertOne(flag('f1', 'comment', 'c1', 'ayesha'))
    await deps.on('appeals').insertOne(appeal('no'))
    await deps.on('staffRequests').insertOne(request('ask', 'KWSC-1107'))
    await deps.on('citizens').insertOne(citizen('paused', { suspension: { until: null, reason: WHY, at: 1 } }))
    await deps.on('staff').insertMany([admin('other', 'CP-0005', ['city.analytics', 'moderation.review']), ...all.map((p, i) => admin(`only-${p}`, `CP-010${i}`, [p]))])
    await deps.db.collection('adminProposals').insertOne({ _id: 'waiting' as never, kind: 'pause', targetId: 'bilal', body: { citizenId: 'bilal', days: null, reason: WHY }, entry: { area: 'people', action: 'Paused an account' }, by: { id: 'other', name: 'Other' }, at: NOW, state: 'open' })
  })
  /** Everything stored, apart from who is signed in. */
  const whole = async () => {
    const names = (await s.deps.db.listCollections().toArray()).map((c) => c.name).filter((n) => !['sessions', 'idempotency'].includes(n)).sort()
    return JSON.stringify(await Promise.all(names.map(async (n) => [n, await s.deps.db.collection(n).find().sort({ _id: 1 }).toArray()])))
  }

  it('is refused to guests, citizens, officials and administrators with only other powers, and changes nothing', async () => {
    const people: [string, Browser, (needs: Capability) => boolean, number][] = [
      ['guest', s.guest, () => true, 401], ['citizen', await s.citizen('ayesha'), () => true, 403], ['official', await s.staff('imran'), () => true, 403],
      ...(await Promise.all(all.map(async (p): Promise<[string, Browser, (needs: Capability) => boolean, number]> => [p, await s.staff(`only-${p}`), (needs) => needs !== p, 403]))),
    ]
    const before = await whole()
    const wrong: string[] = []
    for (const route of routes) for (const [name, who, refusedTo, status] of people) {
      if (!refusedTo(route[2])) continue
      const got = await ask(who, route)
      if (got.status !== status) wrong.push(`${name} ${route[0]} ${route[1]}: ${got.status}`)
    }
    for (const path of ['/admin/platform', '/admin/operations', '/admin/proposals']) for (const [name, who, , status] of people.slice(0, 3)) if ((await who.get(path)).status !== status) wrong.push(`${name} ${path}`)
    expect(wrong).toEqual([])
    expect(await whole()).toBe(before)
    expect(s.events).toEqual([])
  }, 60_000)

  it('works for whoever holds the power, so the refusals above are about the person', async () => {
    const wrong: string[] = []
    for (const route of routes) {
      const got = await ask(await s.staff(`only-${route[2]}`), route)
      // These two wait for, or were asked by, somebody who does not hold the power.
      if (![200, 201, 202].includes(got.status) && !route[1].includes('/proposals/') && !route[1].endsWith('/powers') && !route[1].endsWith('/administrators')) wrong.push(`${route[0]} ${route[1]}: ${got.status} ${JSON.stringify(got.body)}`)
    }
    expect(wrong).toEqual([])
    expect(await brokenAt(s.deps)).toBeNull()
  }, 60_000)

  it('gives each administrator only the part of the office they have the power for', async () => {
    const part = async (p: Capability) => (await (await s.staff(`only-${p}`)).get('/admin/platform')).body
    const [people, moderation, numbers, platform] = await Promise.all(all.map(part))
    expect([people.requests.length, people.flags.length, people.audit.length]).toEqual([1, 0, 0])
    expect([moderation.requests.length, moderation.flags.length, moderation.appeals.length]).toEqual([0, 1, 1])
    expect([numbers.requests.length, numbers.flags.length, numbers.appeals.length, numbers.audit.length]).toEqual([0, 0, 0, 0])
    expect(platform).toMatchObject({ version: 1, zonesVersion: 0, rules: defaultRules, settings: defaultSettings, flags: [] })
  })
})

/* ---------- Moderation ---------- */

describe('a held report', () => {
  beforeEach(() => s.deps.on('reports').insertOne(held('KHI-1')))
  const pass = { outcome: 'passed', category: 'road', severity: 'high', departmentId: 'kmc' }

  it('goes public with the corrections, its author is told, and the AI reads the danger', async () => {
    expect((await sana.post('/admin/reports/KHI-1/decision', pass)).status).toBe(200)
    const doc = await s.deps.on('reports').findOne({ _id: 'KHI-1' })
    expect(doc).toMatchObject({ visibility: 'public', status: 'under_review', category: 'road', severity: 'high', departmentId: 'kmc', version: 2 })
    expect(doc!.history.at(-1)).toMatchObject({ by: 'moderator', passedTo: 'kmc' })
    expect([said.published, said.read]).toEqual([['KHI-1'], ['KHI-1']])
    expect(await s.deps.on('notifications').findOne()).toMatchObject({ recipientId: 'ayesha', title: 'A moderator passed your report on', reportId: 'KHI-1' })
    expect((await oneEntry('Corrected a report and let it through')).changes).toEqual([{ label: 'Problem', before: 'Flooding', after: 'Road' }, { label: 'Severity', before: 'moderate', after: 'high' }, { label: 'Department', before: 'KWSC', after: 'KMC' }])
    expect(await s.deps.on('flags').findOne()).toMatchObject({ targetId: 'KHI-1', by: 'ai', state: 'decided', decision: { kept: true, by: 'Admin sana' } })
  })
  it('stays private when it is refused, and the reason goes to its author only', async () => {
    expect((await sana.post('/admin/reports/KHI-1/decision', { outcome: 'refused', note: 'No' })).body).toMatchObject({ code: 'invalid', fields: { note: expect.any(String) } })
    expect((await sana.post('/admin/reports/KHI-1/decision', { outcome: 'refused', note: WHY })).status).toBe(200)
    expect(await s.deps.on('reports').findOne()).toMatchObject({ visibility: 'refused', status: 'rejected' })
    expect(s.events.filter((e) => e.to.includes('public'))).toEqual([])
    expect(said.published).toEqual([])
    await oneEntry('Turned a report down')
  })
  it('is decided once when two moderators press at the same time', async () => {
    const omar = await second()
    const got = await Promise.all([sana.post('/admin/reports/KHI-1/decision', pass), omar.post('/admin/reports/KHI-1/decision', { outcome: 'refused', note: WHY })])
    expect(got.map((g) => g.status).sort()).toEqual([200, 409])
    expect(await entries()).toHaveLength(1)
    expect((await s.deps.on('reports').findOne())!.history).toHaveLength(2)
    expect(await s.deps.on('notifications').countDocuments()).toBe(1)
  })
  it('keeps nothing at all when a part of the change fails', async () => {
    expect((await sana.post('/admin/reports/KHI-1/decision', { ...pass, departmentId: 'nobody' })).status).toBe(400)
    // The very last step, after the report, the flag and the message.
    await s.deps.on('auditLog').insertOne({ _id: 'audit-1', number: 1 } as never)
    expect((await sana.post('/admin/reports/KHI-1/decision', pass)).status).toBe(409)
    expect(await s.deps.on('reports').findOne()).toMatchObject({ visibility: 'held', version: 1 })
    expect([await s.deps.on('auditLog').countDocuments(), await s.deps.on('notifications').countDocuments(), await s.deps.on('flags').countDocuments(), said.published.length]).toEqual([1, 0, 0, 0])
    expect(s.events).toEqual([])
  })
})

describe('what neighbours point at', () => {
  beforeEach(async () => {
    await s.deps.on('reports').insertOne(report('KHI-2'))
    await s.deps.on('comments').insertOne({ _id: 'c1', reportId: 'KHI-2', authorId: 'bilal', body: 'You are all idiots', createdAt: NOW, helpfulCount: 2 })
    await s.deps.on('flags').insertMany([flag('f1', 'report', 'KHI-2'), flag('f2', 'report', 'KHI-2', 'hina'), flag('f3', 'comment', 'c1', 'ayesha')])
  })
  it('stays when a moderator keeps it, and every open flag gets that answer', async () => {
    expect((await sana.post('/admin/reports/KHI-2/decision', { outcome: 'kept' })).status).toBe(200)
    expect(await s.deps.on('flags').countDocuments({ kind: 'report', state: 'decided', 'decision.kept': true })).toBe(2)
    expect(await s.deps.on('notifications').countDocuments()).toBe(0)
    await oneEntry('Kept a report')
    expect((await sana.post('/admin/reports/KHI-2/decision', { outcome: 'kept' })).status).toBe(409)
  })
  it('leaves every screen when it is taken down, without saying why to strangers', async () => {
    await sana.post('/admin/reports/KHI-2/decision', { outcome: 'refused', note: WHY })
    const status = s.events.filter((e) => e.event.type === 'status')
    expect(status.map((e) => e.to)).toEqual([['citizen:ayesha', 'moderators'], ['public']])
    expect(JSON.stringify(status[0]!.event)).toContain(WHY)
    expect(JSON.stringify(status[1]!.event)).not.toContain(WHY)
    expect((await s.guest.get('/reports/KHI-2')).status).toBe(404)
  })
  it('loses the comment, not its author’s other words, and says why', async () => {
    expect((await sana.post('/admin/comments/c1/decision', { kept: false })).status).toBe(400)
    expect((await sana.post('/admin/comments/c1/decision', { kept: false, note: 'It insults someone.' })).status).toBe(200)
    expect(await s.deps.on('comments').findOne()).toMatchObject({ removed: true })
    expect(await s.deps.on('notifications').findOne()).toMatchObject({ recipientId: 'bilal', title: 'A moderator removed your comment' })
    expect(JSON.stringify(s.events.filter((e) => e.event.type === 'comment'))).not.toMatch(/idiots|bilal/)
    await oneEntry('Removed a comment')
  })
  it('shows a moderator who does not manage people a stand-in for a hidden neighbour', async () => {
    await s.deps.on('staff').insertOne(admin('mod', 'CP-0003', ['moderation.review']))
    const seen = (await (await s.staff('mod')).get('/admin/platform')).body
    expect(JSON.stringify(seen)).not.toContain('hina')
    expect(seen.flags.map((f: Flag) => f.by)).toContain('bilal')
  })
})

describe('an appeal', () => {
  it('reopens a report to another department, once', async () => {
    await s.deps.on('reports').insertOne(refused('KHI-3'))
    await s.deps.on('appeals').insertOne(appeal('KHI-3'))
    const answer = { reopened: true, note: WHY, departmentId: 'kmc' }
    expect((await sana.post('/admin/appeals/appeal-KHI-3/decision', answer)).status).toBe(200)
    const doc = await s.deps.on('reports').findOne()
    expect(doc).toMatchObject({ status: 'under_review', departmentId: 'kmc', visibility: 'public' })
    expect(doc!.history.at(-1)).toMatchObject({ by: 'moderator', passedTo: 'kmc', note: WHY })
    expect(await s.deps.on('notifications').findOne()).toMatchObject({ recipientId: 'ayesha', title: 'Your report is open again' })
    // It was public all along, so it is not announced as new.
    expect(said.published).toEqual([])
    await oneEntry('Reopened a report after an appeal')
    expect((await sana.post('/admin/appeals/appeal-KHI-3/decision', answer)).status).toBe(409)
  })
  it('makes a report public that a moderator had hidden', async () => {
    await s.deps.on('reports').insertOne(refused('KHI-4', 'moderator'))
    await s.deps.on('appeals').insertOne(appeal('KHI-4'))
    await sana.post('/admin/appeals/appeal-KHI-4/decision', { reopened: true, note: WHY })
    expect(said.published).toEqual(['KHI-4'])
  })
  it('can fail, and then the report stays as it was', async () => {
    await s.deps.on('reports').insertOne(refused('KHI-5'))
    await s.deps.on('appeals').insertOne(appeal('KHI-5'))
    await sana.post('/admin/appeals/appeal-KHI-5/decision', { reopened: false, note: WHY })
    expect(await s.deps.on('reports').findOne()).toMatchObject({ status: 'rejected', version: 1 })
    await oneEntry('Kept a decision after an appeal')
  })
})

/* ---------- Staff ---------- */

describe('a request for staff access', () => {
  const answer = (id: string, body: object) => sana.post(`/admin/staff-requests/${id}/decision`, body)
  it('makes the staff record from what was stored', async () => {
    await s.deps.on('staffRequests').insertOne(request('q', 'KWSC-1107'))
    expect((await answer('q', { approved: true })).status).toBe(400)
    expect((await answer('q', { approved: true, zoneId: 'kmc-all' })).status).toBe(400)
    expect((await answer('q', { approved: true, zoneId: 'kwsc-east' })).status).toBe(200)
    expect(await s.deps.on('staff').findOne({ staffNo: 'KWSC-1107' })).toMatchObject({ role: 'official', departmentId: 'kwsc', zoneId: 'kwsc-east', powers: [], workEmail: 'mehwish@kwsc.example' })
    await oneEntry('Gave staff access')
  })
  it('needs a reason when a check failed, and never shares a number', async () => {
    await s.deps.on('staffRequests').insertMany([request('unknown', 'KWSC-9999'), request('taken', 'KWSC-1042')])
    expect((await answer('unknown', { approved: true, zoneId: 'kwsc-east' })).body.fields).toHaveProperty('note')
    expect((await answer('taken', { approved: true, zoneId: 'kwsc-east', note: WHY })).status).toBe(409)
    expect(await entries()).toEqual([])
    expect((await answer('unknown', { approved: true, zoneId: 'kwsc-east', note: WHY })).status).toBe(200)
    expect((await answer('taken', { approved: false, note: WHY })).status).toBe(200)
    expect((await entries()).map((e) => e.action)).toEqual(['Gave staff access', 'Refused staff access'])
  })
})

describe('losing access', () => {
  it('closes the open connection, and the next request is a guest’s', async () => {
    const imran = await s.staff('imran')
    const { body } = await imran.post('/live/ticket')
    const socket = io(s.url, { path: '/live', auth: { ticket: body.ticket }, transports: ['websocket'], reconnection: false })
    const heard: string[] = []
    socket.on('event', (e: { type: string }) => heard.push(e.type))
    await new Promise<void>((ok, no) => { socket.on('connect', () => ok()); socket.on('connect_error', no) })
    expect((await sana.post('/admin/staff/imran/access', { allowed: false })).status).toBe(400)
    expect((await sana.post('/admin/staff/imran/access', { allowed: false, note: WHY })).status).toBe(200)
    await expect.poll(() => socket.connected).toBe(false)
    expect(heard).toContain('access-ended')
    expect((await imran.get('/admin/platform')).status).toBe(401)
    expect(await s.deps.on('sessions').countDocuments({ subjectId: 'imran' })).toBe(0)
    const { body: office } = await sana.get('/admin/platform')
    expect([office.revoked, office.staff[0].name]).toEqual([['imran'], 'Imran'])
    expect((await sana.post('/admin/staff/imran/access', { allowed: true })).status).toBe(200)
    expect((await entries()).map((e) => e.action)).toEqual(['Took access away', 'Gave access back'])
  })
  it('is never something people do to themselves', async () => {
    expect((await sana.post('/admin/staff/sana/access', { allowed: false, note: WHY })).status).toBe(403)
    expect((await sana.put('/admin/staff/sana/powers', { powers: ['people.manage'] })).status).toBe(403)
    expect(await entries()).toEqual([])
  })
})

/* ---------- Citizens ---------- */

describe('citizens', () => {
  it('are paused for some days and told until when, then given back', async () => {
    expect((await sana.post('/admin/citizens/bilal/suspension', { days: 7, reason: WHY })).status).toBe(200)
    expect((await s.deps.on('citizens').findOne({ _id: 'bilal' }))!.suspension).toEqual({ until: NOW + 7 * DAY, reason: WHY, at: NOW })
    expect(await s.deps.on('notifications').findOne()).toMatchObject({ recipientId: 'bilal', kind: 'account', title: 'Your account is paused until 1 January' })
    expect((await sana.post('/admin/citizens/bilal/suspension', { days: 1, reason: WHY })).status).toBe(409)
    expect((await sana.delete('/admin/citizens/bilal/suspension')).status).toBe(200)
    expect(await s.deps.on('citizens').findOne({ _id: 'bilal' })).not.toHaveProperty('suspension')
    expect((await sana.delete('/admin/citizens/bilal/suspension')).status).toBe(409)
    expect((await entries()).map((e) => e.action)).toEqual(['Paused an account for 7 days', 'Gave an account back'])
  })
  it('get a message once, however often it is sent', async () => {
    const send = () => sana.post('/admin/citizens/bilal/message', { body: WHY }, { 'idempotency-key': 'k1' })
    expect([(await send()).status, (await send()).status]).toEqual([200, 200])
    expect(await s.deps.on('notifications').countDocuments({ recipientId: 'bilal' })).toBe(1)
    await oneEntry('Sent a message to a citizen')
  })
  it('stay hidden in the list, in a search and in the log', async () => {
    const { body } = await sana.get('/admin/citizens')
    expect([body.total, body.citizens.length, JSON.stringify(body).includes('Name hina')]).toEqual([3, 3, false])
    expect((await sana.get('/admin/citizens?q=hina')).body.total).toBe(0)
    expect((await sana.get('/admin/citizens?q=.*')).body.total).toBe(0)
    expect((await sana.get('/admin/citizens?q=bil')).body.citizens[0].citizen.name).toBe('Name bilal')
    const first = (await sana.get('/admin/citizens?limit=2')).body
    expect((await sana.get(`/admin/citizens?limit=2&cursor=${first.next}`)).body).toMatchObject({ next: null, citizens: [{ citizen: { id: 'hina', name: '' } }] })
  })
  it('are counted by kind, and the newest reports of one can be read', async () => {
    await s.deps.on('reports').insertMany([report('open'), refused('no')])
    const { body } = await sana.get('/admin/citizens?show=look')
    const all = (await sana.get('/admin/citizens?q=nobody-has-this-name')).body
    // The counts are of everyone, whatever was searched for.
    expect(all).toMatchObject({ total: 0, citizens: [], counts: body.counts })
    expect(body.total).toBe(body.counts.look)
    expect((await sana.get('/admin/citizens?show=paused')).body.total).toBe(body.counts.paused)
    const { authorId } = (await s.deps.on('reports').findOne({ _id: 'no' }))!
    expect(body.citizens.map((c: { citizen: { id: string } }) => c.citizen.id)).toEqual([authorId])
    const { reports } = (await sana.get(`/admin/citizens/${authorId}/reports`)).body
    expect(reports.map((r: { id: string }) => r.id)).toContain('no')
    expect((await sana.get('/admin/citizens/nobody/reports')).body).toEqual({ reports: [] })
  })
  it('are named only after it is written down', async () => {
    expect((await sana.post('/admin/citizens/hina/reveal')).body).toEqual({ name: 'Name hina' })
    expect(JSON.stringify(await oneEntry('Opened a private profile'))).not.toContain('Name hina')
    // When the entry cannot be written, no name leaves.
    await s.deps.on('auditLog').insertOne({ _id: 'audit-2', number: 2 } as never)
    const got = await sana.post('/admin/citizens/hina/reveal')
    expect(got.status).toBe(409)
    expect(JSON.stringify(got.body)).not.toContain('hina')
  })
})

/* ---------- Departments ---------- */

describe('departments', () => {
  it('are added with a first office and the problems they take over', async () => {
    const got = await sana.post('/admin/departments', { name: 'Parks of Karachi', shortName: 'Parks', remit: 'Trees and parks', takes: ['road'] })
    expect(got).toMatchObject({ status: 201, body: { department: { id: 'parks' } } })
    expect((await s.deps.on('zones').findOne({ departmentId: 'parks' }))!.districts.sort()).toEqual(['east', 'west'])
    expect(await s.deps.on('categories').findOne({ _id: 'road' })).toMatchObject({ departmentId: 'parks' })
    expect((await oneEntry('Added a department')).changes).toEqual([{ label: 'Road', before: 'KMC', after: 'Parks' }])
  })
  it('cannot share a short name, or be called what a history calls people', async () => {
    const add = (shortName: string) => sana.post('/admin/departments', { name: 'Something long', shortName, remit: 'Something' })
    expect([(await add('kwsc')).status, (await add('Moderator')).status, (await add('AI')).status]).toEqual([400, 400, 400])
    expect(await entries()).toEqual([])
  })
  it('get officers in their own offices, with their own trades', async () => {
    const add = (more: object) => sana.post('/admin/officers', { name: 'Sajid Mengal', post: 'Pump crew', departmentId: 'kwsc', zoneId: 'kwsc-west', skills: ['flooding'], ...more })
    expect([(await add({ zoneId: 'kmc-all' })).status, (await add({ skills: ['road'] })).status]).toEqual([400, 400])
    expect((await add({})).status).toBe(201)
    expect(await s.deps.on('officers').findOne()).toMatchObject({ zoneId: 'kwsc-west', at: [24.9, 66.9], location: { coordinates: [66.9, 24.9] }, capacity: 3 })
    await oneEntry('Added a field officer')
  })
})

/* ---------- Rules, settings and zones ---------- */

describe('rules, settings and boundaries', () => {
  it('are kept with the version before, and never saved on top of an older one', async () => {
    expect((await sana.patch('/admin/settings', { version: 1, staffHours: 8 })).body).toMatchObject({ version: 2, settings: { staffHours: 8 } })
    expect((await sana.patch('/admin/settings', { version: 1, signUps: false })).status).toBe(409)
    expect((await sana.put('/admin/rules', { version: 1, rules: heavier })).status).toBe(409)
    expect(await s.deps.on('platformHistory').find().toArray()).toMatchObject([{ version: 1, settings: { staffHours: 12 } }])
    expect(await s.deps.on('platform').findOne()).toMatchObject({ version: 2, settings: { signUps: true } })
    expect((await oneEntry('Changed a setting')).changes).toEqual([{ label: 'Staff session', before: '12 hours', after: '8 hours' }])
    expect(s.events).toContainEqual({ to: ['public'], event: { type: 'changed', what: 'platform' } })
  })
  it('are saved once when two people press together', async () => {
    const omar = await second()
    const got = await Promise.all([sana.patch('/admin/settings', { version: 1, signUps: false }), omar.patch('/admin/settings', { version: 1, newReports: false })])
    expect(got.map((g) => g.status).sort()).toEqual([200, 409])
    expect(await entries()).toHaveLength(1)
  })
  it('refuse what the rules of the screens refuse', async () => {
    expect((await sana.put('/admin/rules', { version: 1, rules: rulesWith({ severity: 99 }) })).body.message).toContain('100')
    expect((await sana.patch('/admin/settings', { version: 1, staffHours: 1000 })).status).toBe(400)
    expect((await sana.patch('/admin/settings', { version: 1, announcement: { title: 'Rain', body: 'Call me on 0300 1234567 now', tone: 'info' } })).status).toBe(400)
    expect(await entries()).toEqual([])
  })
  it('refuse boundaries with a gap or an overlap', async () => {
    const save = (list: typeof zones) => sana.put('/admin/zones', { version: 0, zones: list })
    const swap = (id: string, districts: string[]) => zones.map((z) => (z.id === id ? { ...z, districts } : z))
    expect((await save(zones.filter((z) => z.id !== 'kwsc-east'))).body.message).toContain('no office')
    expect((await save(swap('kwsc-east', ['east', 'west']))).body.message).toContain('two offices')
    expect((await save(zones.map((z) => ({ ...z, departmentId: 'kmc' })))).status).toBe(400)
    expect(await s.deps.on('zones').countDocuments()).toBe(3)
    expect(await entries()).toEqual([])
  })
  it('send the people of a closed office to the one that took over', async () => {
    await s.deps.on('officers').insertOne({ _id: 'noor', name: 'Noor', post: 'Crew', departmentId: 'kwsc', zoneId: 'kwsc-west', skills: [], capacity: 3, onShift: true, at: [24.9, 66.9], location: toPoint([24.9, 66.9]) })
    const next = zones.filter((z) => z.id !== 'kwsc-west').map((z) => (z.id === 'kwsc-east' ? { ...z, districts: ['east', 'west'] } : z))
    expect((await sana.put('/admin/zones', { version: 0, zones: next })).body).toEqual({ version: 1 })
    expect(await s.deps.on('officers').findOne()).toMatchObject({ zoneId: 'kwsc-east' })
    expect(await s.deps.on('staff').findOne({ _id: 'imran' })).toMatchObject({ zoneId: 'kwsc-east' })
    expect((await oneEntry('Redrew the boundaries')).target).toEqual({ kind: 'zones', id: 'kwsc', label: 'KWSC' })
    expect((await sana.put('/admin/zones', { version: 0, zones })).status).toBe(409)
  })
})

/* ---------- Two people ---------- */

describe('a change that needs two people', () => {
  const save = (who: Browser) => who.put('/admin/rules', { version: 1, rules: heavier, note: 'Quiet areas waited too long.' })
  const points = async () => (await s.deps.on('platform').findOne())!.rules.points.severity
  const [old, next] = [defaultRules.points.severity, heavier.points.severity]

  it('waits, and takes effect when another administrator agrees', async () => {
    const omar = await second()
    const got = await save(sana)
    expect(got).toMatchObject({ status: 202, body: { done: false, proposalId: expect.any(String) } })
    expect(await points()).toBe(old)
    await oneEntry('Proposed a change: changed the priority rules')
    expect((await save(omar)).status).toBe(409)
    const at = `/admin/proposals/${got.body.proposalId}`
    expect((await sana.post(`${at}/agree`)).status).toBe(403)
    expect((await sana.get('/admin/proposals')).body.proposals).toMatchObject([{ mine: true, by: 'Admin sana', kind: 'rules' }])
    // A setting may change while it waits.
    await sana.patch('/admin/settings', { version: 1, signUps: false })
    expect((await omar.post(`${at}/agree`)).status).toBe(200)
    expect(await points()).toBe(next)
    expect((await entries()).at(-1)).toMatchObject({ actor: 'Admin omar', action: 'Changed the priority rules', note: 'Quiet areas waited too long. Proposed by Admin sana.' })
    expect((await omar.post(`${at}/agree`)).status).toBe(409)
    expect(await brokenAt(s.deps)).toBeNull()
  })
  it('happens once when two people agree together', async () => {
    const omar = await second()
    await s.deps.on('staff').insertOne(admin('nida', 'CP-0003', all))
    const nida = await s.staff('nida')
    const { proposalId } = (await save(sana)).body
    const got = await Promise.all([omar.post(`/admin/proposals/${proposalId}/agree`), nida.post(`/admin/proposals/${proposalId}/agree`)])
    expect(got.map((g) => g.status).sort()).toEqual([200, 409])
    expect(await entries()).toHaveLength(2)
  })
  it('takes effect at once when nobody else could agree, and the log says so', async () => {
    await s.deps.on('staff').insertMany([admin('mod', 'CP-0003', ['moderation.review']), { ...admin('gone', 'CP-0004', all), revokedAt: 1 }])
    expect((await save(sana)).status).toBe(200)
    expect(await points()).toBe(next)
    expect((await oneEntry('Changed the priority rules')).note).toContain('Nobody else could agree')
  })
  it('is taken back, turned down, or dies with the access of whoever asked', async () => {
    const omar = await second()
    const first = (await save(sana)).body.proposalId
    await sana.post(`/admin/proposals/${first}/withdraw`)
    const again = (await save(sana)).body.proposalId
    await s.deps.on('staff').updateOne({ _id: 'sana' }, { $set: { powers: ['moderation.review'] } })
    expect((await omar.post(`/admin/proposals/${again}/agree`)).status).toBe(409)
    expect((await sana.post(`/admin/proposals/${again}/agree`)).status).toBe(403)
    expect((await omar.post(`/admin/proposals/${again}/withdraw`)).status).toBe(200)
    expect(await points()).toBe(old)
    expect((await entries()).map((e) => e.action)).toEqual(['Proposed a change: changed the priority rules', 'Withdrew a proposal: changed the priority rules', 'Proposed a change: changed the priority rules', 'Turned a proposal down: changed the priority rules'])
  })
  it('covers a pause without an end', async () => {
    const omar = await second()
    const { body } = await sana.post('/admin/citizens/bilal/suspension', { days: null, reason: WHY })
    expect(await s.deps.on('citizens').findOne({ _id: 'bilal' })).not.toHaveProperty('suspension')
    expect(await s.deps.on('notifications').countDocuments()).toBe(0)
    await omar.post(`/admin/proposals/${body.proposalId}/agree`)
    expect((await s.deps.on('citizens').findOne({ _id: 'bilal' }))!.suspension).toMatchObject({ until: null })
    expect(await s.deps.on('notifications').findOne()).toMatchObject({ title: 'Your account is paused' })
  })
  it('covers making and changing an administrator, with no more power than the giver has', async () => {
    const omar = await second()
    const { body } = await sana.post('/admin/administrators', administrator)
    expect(await s.deps.on('staff').countDocuments({ staffNo: 'CP-0009' })).toBe(0)
    expect((await omar.post(`/admin/proposals/${body.proposalId}/agree`)).status).toBe(200)
    expect(await s.deps.on('staff').findOne({ staffNo: 'CP-0009' })).toMatchObject({ role: 'admin', powers: ['moderation.review'], departmentId: null })
    await s.deps.on('staff').insertOne(admin('hr', 'CP-0003', ['people.manage']))
    const hr = await s.staff('hr')
    expect((await hr.put('/admin/staff/omar/powers', { powers: ['people.manage'] })).status).toBe(202)
    expect((await hr.put('/admin/staff/admin-cp-0009/powers', { powers: ['platform.configure', 'moderation.review'] })).status).toBe(403)
    // It is about Omar, and Sana can answer instead.
    const [open] = (await omar.get('/admin/proposals')).body.proposals
    expect((await omar.post(`/admin/proposals/${open.id}/agree`)).status).toBe(403)
    expect((await sana.post(`/admin/proposals/${open.id}/agree`)).status).toBe(200)
    expect(await s.deps.on('staff').findOne({ _id: 'omar' })).toMatchObject({ powers: ['people.manage'] })
  })
  it('covers taking access away from an administrator', async () => {
    const omar = await second()
    await s.deps.on('staff').insertOne(admin('nida', 'CP-0003', ['moderation.review']))
    const nida = await s.staff('nida')
    const { body } = await sana.post('/admin/staff/nida/access', { allowed: false, note: WHY })
    expect((await nida.get('/admin/platform')).status).toBe(200)
    await omar.post(`/admin/proposals/${body.proposalId}/agree`)
    expect((await nida.get('/admin/platform')).status).toBe(401)
  })
})

/* ---------- Reading ---------- */

describe('what administrators read', () => {
  it('is an audit log in pages, by kind, person, days and words', async () => {
    await sana.patch('/admin/settings', { version: 1, signUps: false })
    await sana.post('/admin/citizens/bilal/message', { body: WHY })
    s.at(NOW + 3 * DAY)
    sana = await s.staff('sana')
    await sana.patch('/admin/settings', { version: 2, signUps: true })
    const got = async (query: string) => (await sana.get(`/admin/audit?${query}`)).body
    const first = await got('limit=2')
    expect(first.entries.map((e: { action: string }) => e.action)).toEqual(['Changed a setting', 'Sent a message to a citizen'])
    expect((await got(`limit=2&cursor=${first.next}`))).toMatchObject({ next: null, entries: [{ action: 'Changed a setting' }] })
    expect([(await got('area=people')).entries.length, (await got('days=1')).entries.length, (await got('actor=Nobody')).entries.length, (await got('words=BILAL%20checked')).entries.length, (await got('words=.*')).entries.length]).toEqual([1, 1, 0, 1, 0])
    expect(first.entries[0]).not.toHaveProperty('actorId')
    expect((await sana.get('/admin/audit/check')).body).toMatchObject({ whole: true, count: 3 })
    await s.deps.on('auditLog').updateOne({ number: 2 }, { $set: { actor: 'Somebody else' } })
    expect((await sana.get('/admin/audit/check')).body).toMatchObject({ whole: false, brokenAt: 2, entry: { action: 'Sent a message to a citizen' } })
  })
  it('is every department’s work, and what people made of the AI’s answers', async () => {
    await s.deps.on('reports').insertMany([report('KHI-7', { departmentId: 'kmc', category: 'road' }), held('KHI-8')])
    await s.deps.on('workOrders').insertOne({ _id: 'WO-7', reportId: 'KHI-7', departmentId: 'kmc', officerId: 'x', plannedFor: 1, instructions: 'Private to KMC', createdAt: 1, done: [], log: [] })
    expect((await sana.get('/admin/history')).body).toMatchObject([{ id: 'KHI-7', departmentId: 'kmc', zoneId: 'kmc-all', officerId: 'x', districtId: 'east' }])
    expect((await sana.get('/admin/model-runs')).body.runs).toMatchObject([{ id: 'KHI-7', category: 'flooding', final: { category: 'road', departmentId: 'kmc' } }])
    const { body } = await sana.get('/admin/operations')
    expect(body.orders).toHaveProperty('KHI-7')
    expect(JSON.stringify(body)).not.toContain('Private to KMC')
    expect((await sana.get('/admin/roster')).body.roster).toEqual([{ staffNo: 'KWSC-1107', name: 'Mehwish Tanveer', departmentId: 'kwsc' }])
  })
})

/* ---------- The website's side ---------- */

describe('the live website', () => {
  /** What the browser does: the same addresses, on the site's own origin, with its cookie. */
  const real = globalThis.fetch
  const signedInAs = (who: Browser) => vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) =>
    real(url.startsWith('/') ? `${s.url}${url}` : url, url.startsWith('/') ? { ...init, headers: { ...init.headers, cookie: who.cookie(), origin: 'http://localhost:5180' } } : init))
  const decide = (action: Sent) => live.decide(action)

  it('loads the office for administrators, and only the rules for everyone else', async () => {
    signedInAs(s.guest)
    expect(await live.loadPlatform()).toMatchObject({ audit: [], requests: [], rules: defaultRules, settings: defaultSettings })
    await expect(decide({ type: 'settings', settings: { ...defaultSettings, signUps: false } })).rejects.toMatchObject({ status: 409 })
    await expect(live.listRoster()).rejects.toMatchObject({ status: 401 })
    signedInAs(sana)
    const office = await live.loadPlatform()
    expect(office).not.toHaveProperty('version')
    expect(office.zones).toHaveLength(3)
    expect([(await live.listRoster()).length, (await live.loadModelRuns()).length, (await live.loadOperations([])).officers.length]).toEqual([1, 0, 0])
  })
  it('sends each decision to its own address', async () => {
    const { deps } = s
    await deps.on('reports').insertMany([held('KHI-1'), refused('KHI-3')])
    await deps.on('appeals').insertOne(appeal('KHI-3'))
    await deps.on('staffRequests').insertOne(request('q', 'KWSC-1107'))
    signedInAs(sana)
    await live.loadPlatform()
    const about = { reportId: 'KHI-1', authorId: 'somebody', title: 'Made up' }
    await expect(decide({ type: 'report', ...about, outcome: 'passed' })).rejects.toMatchObject({ code: 'invalid' })
    await decide({ type: 'report', ...about, outcome: 'passed', labels: { category: 'road', severity: 'high', departmentId: 'kmc' } })
    const { state: _s, refusalId: _r, _id, ...plain } = appeal('KHI-3')
    await decide({ type: 'appeal', title: 'Made up', appeal: { ...plain, id: _id, decision: { reopened: true, by: 'Made up', at: 1, note: WHY } } })
    const { state: _t, _id: q, ...asked } = request('q', 'KWSC-1107')
    await decide({ type: 'staff', request: { ...asked, id: q }, official: { id: 'made-up', staffNo: 'X', name: 'X', title: 'X', departmentId: 'kmc', zoneId: 'kwsc-east' } })
    await decide({ type: 'access', officialId: 'imran', allowed: false, note: WHY })
    await decide({ type: 'suspension', citizenId: 'bilal', until: Date.now() + 7 * DAY, reason: WHY })
    await decide({ type: 'restore', citizenId: 'bilal' })
    await decide({ type: 'warning', citizenId: 'bilal', body: WHY })
    await decide({ type: 'officer', officer: { id: 'made-up', name: 'Sajid Mengal', post: 'Pump crew', departmentId: 'kwsc', zoneId: 'kwsc-west', skills: ['flooding'], capacity: 99, onShift: true, at: [0, 0] } })
    await decide({ type: 'zones', zones: zones.map((z) => ({ ...z, name: `${z.name} office` })) as never })
    await decide({ type: 'department', department: { id: 'parks', name: 'Parks of Karachi', shortName: 'Parks', remit: 'Trees and parks' }, owns: ['road'] })
    await decide({ type: 'settings', settings: { ...defaultSettings, signUps: false } })
    // On top of the one before, without loading anything again.
    await decide({ type: 'settings', settings: { ...defaultSettings, signUps: false, staffHours: 8 } })
    expect((await entries()).map((e) => e.action)).toEqual([
      'Corrected a report and let it through', 'Reopened a report after an appeal', 'Gave staff access', 'Took access away', 'Paused an account for 7 days', 'Gave an account back',
      'Sent a message to a citizen', 'Added a field officer', 'Redrew the boundaries', 'Added a department', 'Changed a setting', 'Changed a setting',
    ])
    expect(await deps.on('staff').findOne({ staffNo: 'KWSC-1107' })).toMatchObject({ departmentId: 'kwsc', name: 'Mehwish Tanveer' })
    expect(await adminOffice.revealName('hina')).toBe('Name hina')
    expect(await adminOffice.checkAudit()).toMatchObject({ whole: true, count: 13 })
  }, 60_000)
  it('never takes a proposal for a change', async () => {
    const omar = await second()
    signedInAs(sana)
    await live.loadPlatform()
    await expect(decide({ type: 'rules', rules: heavier })).rejects.toMatchObject({ status: 202, code: WAITS, message: expect.stringContaining('has to agree') })
    signedInAs(omar)
    const [open] = await adminOffice.listProposals()
    await adminOffice.agree(open!.id)
    expect((await live.loadPlatform()).rules).toEqual(heavier)
  })
})
