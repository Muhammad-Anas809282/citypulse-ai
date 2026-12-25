import { io } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { defaultRules, defaultSettings } from '@/domain/platform'
import { brokenAt, record } from '../src/core/audit'
import { readConfig } from '../src/core/config'
import { lock, unlock } from '../src/core/crypto'
import type { CitizenDoc, ReportDoc, StaffDoc } from '../src/core/docs'
import { fromPoint, toArea, toPoint } from '../src/core/geo'
import { ceiling, spend } from '../src/core/limits'
import { personIn, reportView, visibleTo } from '../src/core/views'
import { may, type Who } from '../src/core/who'
import { openServer } from './harness'

let s: Awaited<ReturnType<typeof openServer>>
beforeAll(async () => { s = await openServer({ PROXY_SECRET: 'p'.repeat(20) }) })
afterAll(() => s?.close())

const citizen = (id: string, more: Partial<CitizenDoc> = {}): CitizenDoc => ({ _id: id, name: `Name ${id}`, bio: 'About me', homeArea: 'Lyari', followedAreas: ['Saddar'], interests: ['road'], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 5, ...more })
const official: StaffDoc = { _id: 'imran', staffNo: 'KWSC-1042', name: 'Imran', title: 'Desk', role: 'official', departmentId: 'kwsc', zoneId: 'kwsc-east', workEmail: 'i@kwsc.example', powers: [], revokedAt: null }

describe('settings', () => {
  const good = { MONGODB_URI: 'x', APP_SECRET: 'a'.repeat(32), AUDIT_SECRET: 'b'.repeat(32) }
  it('stop the server when they are wrong, and never repeat a secret', () => {
    expect(() => readConfig({ ...good, APP_SECRET: 'short-secret' })).toThrow(/^These settings are missing or wrong: APP_SECRET$/)
    expect(() => readConfig({ ...good, AUDIT_SECRET: good.APP_SECRET })).toThrow('must not be the same')
    expect(() => readConfig({ ...good, NODE_ENV: 'production', CODES: 'screen' })).toThrow('refused in production')
    expect(() => readConfig({ ...good, NODE_ENV: 'production' })).toThrow('R2_BUCKET')
  })
})

describe('places', () => {
  it('turn round on the way in and on the way out', () => {
    expect(toPoint([24.9, 67.1])).toEqual({ type: 'Point', coordinates: [67.1, 24.9] })
    expect(fromPoint(toPoint([24.9, 67.1]))).toEqual([24.9, 67.1])
    const ring = toArea([[1, 2], [3, 4], [5, 6]]).coordinates[0]!
    expect(ring).toEqual([[2, 1], [4, 3], [6, 5], [2, 1]])
  })
  it('are found by distance and by border', async () => {
    const near = { _id: 'KHI-1', location: toPoint([24.92, 67.09]) } as ReportDoc
    await s.deps.on('reports').insertMany([near, { _id: 'KHI-2', location: toPoint([24.86, 67.0]) } as ReportDoc])
    const found = await s.deps.on('reports').find({ location: { $near: { $geometry: toPoint([24.921, 67.091]), $maxDistance: 1000 } } }).toArray()
    expect(found.map((r) => r._id)).toEqual(['KHI-1'])
    await s.deps.on('districts').insertOne({ _id: 'east', name: 'East', label: [24.9, 67.1], ring: [], border: toArea([[24.8, 67.05], [25, 67.05], [25, 67.2], [24.8, 67.2]]) })
    expect(await s.deps.on('districts').countDocuments({ border: { $geoIntersects: { $geometry: toPoint([24.92, 67.09]) } } })).toBe(1)
  })
})

describe('requests', () => {
  it('that change something are refused from any other site', async () => {
    const send = (headers: Record<string, string>) => fetch(`${s.url}/api/v1/live/ticket`, { method: 'POST', headers })
    expect((await send({})).status).toBe(403)
    expect((await send({ 'x-citypulse': '1', origin: 'https://evil.example' })).status).toBe(403)
    expect((await send({ 'x-citypulse': '1', origin: 'http://localhost:5180' })).status).toBe(200)
  })
  it('that go nowhere, or that nobody can read, get the same plain shape', async () => {
    expect(await s.guest.get('/nowhere')).toMatchObject({ status: 404, body: { code: 'missing' } })
    const bad = await fetch(`${s.url}/api/v1/live/ticket`, { method: 'POST', headers: { 'x-citypulse': '1', 'content-type': 'application/json' }, body: '{' })
    expect([bad.status, (await bad.json()).code]).toEqual([400, 'invalid'])
  })
})

describe('people', () => {
  it('are who their session says, until it ends', async () => {
    const { deps } = s
    await deps.on('staff').insertOne(official)
    const { whoIs } = await import('../src/core/who')
    const person = await s.staff('imran')
    expect(person.cookie()).toContain('citypulse=')
    const { _id } = (await deps.on('sessions').findOne({ subjectId: 'imran' }))!
    expect(await whoIs(deps, _id)).toMatchObject({ kind: 'staff', role: 'official', departmentId: 'kwsc' })
    await deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, staffHours: 4 }, changedBy: 'x', at: 1 })
    s.at(Date.now() + 5 * 3_600_000)
    expect((await whoIs(deps, _id)).kind).toBe('guest')
    s.at(null)
    await deps.on('staff').updateOne({ _id: 'imran' }, { $set: { revokedAt: 1 } })
    expect((await whoIs(deps, _id)).kind).toBe('guest')
  })
  it('may do what their role and their own powers allow, and no more', () => {
    const admin: Who = { kind: 'staff', staffId: 'a', name: 'A', role: 'admin', departmentId: null, zoneId: null, powers: ['moderation.review'], sessionId: 's' }
    expect([may(admin, 'moderation.review'), may(admin, 'platform.configure'), may(admin, 'queue.manage'), may({ kind: 'guest' }, 'people.manage')]).toEqual([true, false, false, false])
  })
})

describe('what leaves the server', () => {
  const hidden = citizen('hina', { hideName: true, suspension: { until: null, reason: 'Private', at: 1 } })
  const report = { _id: 'KHI-9', authorId: 'hina', visibility: 'public', version: 4, risk: { danger: 1 }, title: 'T' } as unknown as ReportDoc
  const stranger: Who = { kind: 'citizen', citizenId: 'bilal', sessionId: 's' }
  it('never holds a hidden person’s name or id, or the same stand-in twice', () => {
    const [a, b] = [personIn(s.deps, hidden, stranger, 'KHI-9'), personIn(s.deps, hidden, stranger, 'KHI-8')]
    expect(JSON.stringify(a)).not.toMatch(/Name hina|"hina"|About me|Saddar|Private/)
    expect(a).toMatchObject({ hideName: true, homeArea: 'Lyari', name: '' })
    expect(a.id).not.toBe(b.id)
    expect(reportView(s.deps, report, stranger, hidden).authorId).toBe(a.id)
    expect(reportView(s.deps, report, { kind: 'citizen', citizenId: 'hina', sessionId: 's' }, hidden).authorId).toBe('hina')
  })
  it('names its fields, so the server’s own stay here', () => {
    const sent = reportView(s.deps, report, stranger, hidden)
    expect(Object.keys(sent)).not.toEqual(expect.arrayContaining(['visibility']))
    expect(['version', 'risk', 'visibility', 'location'].filter((k) => k in sent)).toEqual([])
  })
  it('leaves out a stranger’s settings', () => {
    expect(personIn(s.deps, citizen('zara'), stranger, 'KHI-9')).toMatchObject({ id: 'zara', name: 'Name zara', followedAreas: [], interests: [] })
  })
  it('starts from what someone may see', () => {
    expect(visibleTo({ kind: 'guest' })).toEqual({ visibility: 'public' })
    expect(visibleTo(stranger)).toEqual({ $or: [{ visibility: 'public' }, { authorId: 'bilal' }] })
  })
})

describe('the audit log', () => {
  const entry = (n: number) => ({ area: 'platform' as const, action: `Did ${n}`, target: { kind: 'rules' as const, id: 'r', label: 'Rules' }, changes: [{ label: 'x', before: '1', after: '2' }] })
  it('stays whole when many write at once, and shows any change', async () => {
    const { deps } = s
    await Promise.all(Array.from({ length: 8 }, (_, n) => deps.together((session) => record(deps, session, { id: 'a', name: 'A' }, entry(n)))))
    expect(await deps.on('auditLog').countDocuments()).toBe(8)
    expect(await brokenAt(deps)).toBeNull()
    await deps.on('auditLog').updateOne({ number: 5 }, { $set: { action: 'Did nothing' } })
    expect(await brokenAt(deps)).toBe(5)
    await deps.on('auditLog').deleteMany({ number: { $gte: 5 } })
    expect(await brokenAt(deps)).toBe(5)
  })
  it('does not keep an entry for a change that failed', async () => {
    const before = await s.deps.on('auditLog').countDocuments()
    await expect(s.deps.together(async (session) => { await record(s.deps, session, { id: 'a', name: 'A' }, entry(1)); throw new Error('no') })).rejects.toThrow('no')
    expect(await s.deps.on('auditLog').countDocuments()).toBe(before)
  })
})

describe('limits and secrets', () => {
  it('stop one network that asks without end, and nobody else', () => {
    let now = 1_000_000
    const guard = ceiling({ now: () => now }, (req) => req.ip!, 3)
    const ask = (ip: string) => { let passed = false; guard({ ip } as never, {} as never, () => { passed = true }); return passed }
    expect([ask('a'), ask('a'), ask('a')]).toEqual([true, true, true])
    expect(() => ask('a')).toThrow('too often')
    expect(ask('b')).toBe(true)
    now += 60_000
    expect(ask('a')).toBe(true)
  })
  it('count every try, also when they come together', async () => {
    const tries = await Promise.allSettled(Array.from({ length: 6 }, () => spend(s.deps, 'codePerPerson', 'someone')))
    expect(tries.filter((t) => t.status === 'fulfilled')).toHaveLength(3)
  })
  it('lock what has to be read again, and notice tampering', () => {
    const locked = lock('k'.repeat(32), 'contact', 'a@b.example')
    expect(unlock('k'.repeat(32), 'contact', locked)).toBe('a@b.example')
    expect(() => unlock('k'.repeat(32), 'other', locked)).toThrow()
  })
})

describe('live events', () => {
  const join = async (browser: { post: (p: string) => Promise<{ body: { ticket: string } }> }) => {
    const { body } = await browser.post('/live/ticket')
    const socket = io(s.url, { path: '/live', auth: { ticket: body.ticket }, transports: ['websocket'], reconnection: false })
    const heard: unknown[] = []
    socket.on('event', (e) => heard.push(e))
    await new Promise<void>((ok, no) => { socket.on('connect', () => ok()); socket.on('connect_error', (e) => no(e)) })
    return { socket, heard, ticket: body.ticket }
  }
  it('reach only the person they are for, and a ticket works once', async () => {
    const [mine, other] = [await join(await s.citizen('ayesha')), await join(s.guest)]
    s.deps.publish('citizen:ayesha', { type: 'access-ended' })
    s.deps.publish('public', { type: 'changed', what: 'city' })
    await expect.poll(() => [mine.heard.length, other.heard.length]).toEqual([2, 1])
    const again = io(s.url, { path: '/live', auth: { ticket: mine.ticket }, transports: ['websocket'], reconnection: false })
    await expect(new Promise((ok, no) => { again.on('connect', () => ok(null)); again.on('connect_error', (e) => no(e)) })).rejects.toThrow('ticket')
    s.deps.disconnect('citizen:ayesha')
    await expect.poll(() => mine.socket.connected).toBe(false)
    other.socket.close()
  })
})
