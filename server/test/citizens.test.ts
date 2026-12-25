import { randomUUID } from 'node:crypto'
import { io } from 'socket.io-client'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readComment } from '@/data/ai/moderation'
import { defaultRules, defaultSettings } from '@/domain/platform'
import type { ReportDraft, Triage } from '@/domain/reporting'
import type { CommunityEvent } from '@/domain/types'
import { lock } from '../src/core/crypto'
import type { CitizenDoc, MediaDoc, ReportDoc } from '../src/core/docs'
import { toArea, toPoint } from '../src/core/geo'
import { limits } from '../src/core/limits'
import { forgetOldJourneys } from '../src/modules/citizens/travel'
import { openServer, type Browser } from './harness'

/** What the AI said earlier, by the person it was said to. B8 keeps these for real. */
const readings = vi.hoisted(() => new Map<string, { citizenId: string; draft: unknown; triage: unknown }>())
const risks = vi.hoisted(() => [] as string[])
vi.mock('../src/modules/ai/index', () => ({
  readReportFor: async () => { throw new Error('not asked here') },
  triageById: async (_d: unknown, citizenId: string, id: string) => {
    const kept = readings.get(id)
    return kept?.citizenId === citizenId ? kept : null
  },
  readRiskOf: async (_d: unknown, id: string) => void risks.push(id),
  readCommentFor: async (_d: unknown, body: string) => readComment(body),
}))

let s: Awaited<ReturnType<typeof openServer>>
let [ayesha, bilal]: Browser[] = []
const person = (id: string, more: Partial<CitizenDoc> = {}): CitizenDoc => ({ _id: id, name: `Name ${id}`, bio: '', homeArea: null, followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 5, ...more })
beforeAll(async () => {
  s = await openServer()
  const { deps } = s
  await deps.on('citizens').insertMany([person('ayesha', { homeArea: 'Gulshan-e-Iqbal' }), person('bilal'), person('hina', { hideName: true, homeArea: 'Lyari' }), person('paused', { suspension: { until: null, reason: 'x', at: 1 } }), person('near', { followedAreas: ['Gulshan-e-Iqbal'] }), person('leaver', { hideName: false }), person('busy')])
  await deps.on('departments').insertMany([{ _id: 'kwsc', name: 'Water', shortName: 'KWSC', remit: 'Water' }, { _id: 'kmc', name: 'City', shortName: 'KMC', remit: 'Roads' }])
  await deps.on('categories').insertMany([{ _id: 'water', label: 'Water', example: '', departmentId: 'kwsc' }, { _id: 'road', label: 'Road', example: '', departmentId: 'kmc' }])
  await deps.on('areas').insertMany([{ _id: 'Gulshan-e-Iqbal' }, { _id: 'Lyari' }])
  await deps.on('districts').insertOne({ _id: 'east', name: 'East', label: [24.9, 67.1], ring: [[24.8, 67.05], [25, 67.05], [25, 67.2], [24.8, 67.2]], border: toArea([[24.8, 67.05], [25, 67.05], [25, 67.2], [24.8, 67.2]]) })
  await deps.on('counters').insertOne({ _id: 'reports', next: 2044 })
  ;[ayesha, bilal] = [await s.citizen('ayesha'), await s.citizen('bilal')]
})
afterAll(() => s?.close())
beforeEach(async () => { s.at(null); await s.deps.on('limits').deleteMany() })

/* ---------- Making things ---------- */

const draftOf = (more: Partial<ReportDraft> = {}): ReportDraft => ({ media: [], body: 'The main line has been leaking since this morning.', position: [24.92, 67.09], area: 'Gulshan-e-Iqbal', place: 'NIPA Chowrangi', placeAt: [24.92, 67.09], ...more })
const triageOf = (more: Partial<Triage> = {}): Triage => ({
  language: 'English', title: 'Main line leaking', category: { value: 'water', confidence: 0.9, reasons: [], alternatives: [] }, severity: { value: 'high', confidence: 0.8, reasons: [], alternatives: [] },
  department: { value: 'kwsc', confidence: 0.9, reasons: [], alternatives: [] }, moderation: { verdict: 'clear', checks: [] }, duplicates: [], emergency: false, evidence: [], detections: {}, ...more,
})
const choices = { title: 'Main line leaking', category: 'water', severity: 'high', departmentId: 'kwsc' }
const reading = (citizenId: string, draft = draftOf(), triage = triageOf()) => {
  const id = randomUUID()
  readings.set(id, { citizenId, draft, triage })
  return id
}
const send = (b: Browser, triageId: string, more: object = {}, key: string = triageId) => b.post('/reports', { triageId, choices, media: [], ...more }, { 'idempotency-key': key })
const unsure = triageOf({ category: null, moderation: { verdict: 'review', checks: [] } })

let made = 0
/** A report that is simply there. */
async function report(authorId: string, more: Partial<ReportDoc> = {}): Promise<string> {
  const _id = `KHI-${++made}`
  await s.deps.on('reports').insertOne({
    _id, title: 'Open manhole', body: 'It is wide open and dark.', area: 'Lyari', place: 'Chakiwara', position: [24.87, 66.99], location: toPoint([24.87, 66.99]), districtId: null, category: 'road', severity: 'high', status: 'under_review',
    departmentId: 'kmc', authorId, createdAt: 10, media: [], confirmCount: 5, followerCount: 1, history: [{ id: 'h', status: 'submitted', at: 10, by: 'citizen' }], visibility: 'public', version: 1, ...more,
  })
  return _id
}
const stored = async (id: string) => (await s.deps.on('reports').findOne({ _id: id }))!
const say = (b: Browser, reportId: string, body = 'I saw it too.', more: object = {}) => {
  const id = randomUUID()
  return b.post(`/reports/${reportId}/comments`, { id, body, ...more }, { 'idempotency-key': id })
}

/** A browser that listens, as the website does. */
async function listen(b: Browser, watch?: string) {
  const { body } = await b.post('/live/ticket')
  const socket = io(s.url, { path: '/live', auth: { ticket: body.ticket }, transports: ['websocket'], reconnection: false })
  const heard: CommunityEvent[] = []
  socket.on('event', (e: CommunityEvent) => heard.push(e))
  await new Promise<void>((ok, no) => { socket.on('connect', () => ok()); socket.on('connect_error', no) })
  if (watch) {
    socket.emit('watch', watch)
    // The room is joined after a look in the database, which nothing here can wait for.
    await new Promise((r) => setTimeout(r, 250))
  }
  return { heard, types: () => heard.map((e) => e.type), close: () => socket.close() }
}

/* ---------- Reports ---------- */

describe('sending a report', () => {
  it('makes it from what the AI read, and the server decides everything else', async () => {
    const { status, body: { report: sent } } = await send(ayesha!, reading('ayesha'))
    expect(status).toBe(201)
    expect(sent).toMatchObject({ id: 'KHI-2045', authorId: 'ayesha', status: 'submitted', body: draftOf().body, confirmCount: 0, followerCount: 1, triage: { verdict: 'clear', corrected: [] } })
    expect(sent).not.toHaveProperty('version')
    const kept = await stored('KHI-2045')
    expect(kept).toMatchObject({ districtId: 'east', visibility: 'public', location: { coordinates: [67.09, 24.92] } })
    expect(await s.deps.on('engagements').countDocuments({ citizenId: 'ayesha', action: 'follow', targetId: 'KHI-2045' })).toBe(1)
    await expect.poll(async () => (await stored('KHI-2045')).status).toBe('under_review')
    expect((await stored('KHI-2045')).history.at(-1)).toMatchObject({ by: 'ai', status: 'under_review' })
    expect(risks).toContain('KHI-2045')
    expect((await ayesha!.get('/me/community')).body.engagement.followed).toContain('KHI-2045')
  })
  it('once, however often a weak connection repeats it', async () => {
    const id = reading('ayesha')
    const before = await s.deps.on('reports').countDocuments()
    const first = await send(ayesha!, id)
    const [second, third] = await Promise.all([send(ayesha!, id), send(ayesha!, id)])
    expect([second.body, third.body]).toEqual([first.body, first.body])
    const other = reading('ayesha')
    const race = await Promise.all([send(ayesha!, other), send(ayesha!, other)])
    expect(race.filter((r) => r.status === 201).length).toBeGreaterThan(0)
    expect(race.every((r) => [201, 409].includes(r.status))).toBe(true)
    expect(await s.deps.on('reports').countDocuments()).toBe(before + 2)
  })
  it('gives two people two numbers at the same moment', async () => {
    const [a, b] = await Promise.all([send(ayesha!, reading('ayesha')), send(bilal!, reading('bilal'))])
    expect([a.status, b.status]).toEqual([201, 201])
    expect(a.body.report.id).not.toBe(b.body.report.id)
  })
  it('refuses what it should, in words, and keeps nothing', async () => {
    const before = await s.deps.on('reports').countDocuments()
    const { deps } = s
    const blocked = triageOf({ moderation: { verdict: 'blocked', checks: [{ id: 'respect', ok: false, text: 'Contains an insult: “x”' }, { id: 'civic', ok: true, text: 'A city problem' }] } })
    const refusals = [
      await send(ayesha!, 'made-up'),
      await send(ayesha!, reading('bilal')),
      await send(ayesha!, reading('ayesha', draftOf(), blocked)),
      await send(ayesha!, reading('ayesha', draftOf({ position: null }))),
      await send(ayesha!, reading('ayesha', draftOf({ position: [31.5, 74.3], placeAt: null }))),
      await send(ayesha!, reading('ayesha', draftOf({ area: 'Lahore' }))),
      await send(ayesha!, reading('ayesha', draftOf({ body: 'Call me on 0300 1234567 about this leak' }))),
      await send(ayesha!, reading('ayesha'), { choices: { ...choices, title: 'x' } }),
      await send(ayesha!, reading('ayesha'), { choices: { ...choices, departmentId: 'nobody' } }),
      await send(ayesha!, reading('ayesha'), { authorId: 'bilal' }),
      await send(ayesha!, reading('ayesha'), { media: [{ id: 'a', source: 'upload', kind: 'image', fileKey: 'never-shown', alt: '' }] }),
      await send(s.guest, reading('ayesha')),
    ]
    expect(refusals.map((r) => r.status)).toEqual([409, 409, 400, 400, 400, 400, 400, 400, 400, 400, 409, 401])
    expect([refusals[0]!.body.code, refusals[2]!.body.message, refusals[4]!.body.message]).toEqual(['check_again', 'This cannot be published yet. Contains an insult: “x”.', 'That place is outside Karachi.'])
    await deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, newReports: false }, changedBy: 'x', at: 1 })
    expect((await send(ayesha!, reading('ayesha'))).status).toBe(403)
    await deps.on('platform').deleteMany()
    expect(await deps.on('reports').countDocuments()).toBe(before)
    expect((await deps.on('counters').findOne({ _id: 'reports' }))!.next).toBe(Math.max(...(await deps.on('reports').find().toArray()).map((r) => Number(r._id.slice(4)))))
  })
  it('takes the sender’s own photos with it, once', async () => {
    const photo = (id: string, ownerId: string): MediaDoc => ({ _id: id, ownerId, ownerKind: 'citizen', kind: 'image', state: 'ready', bytes: 1, reportId: null, at: 1 })
    await s.deps.on('media').insertMany([photo('p1', 'ayesha'), photo('p2', 'bilal')])
    const media = (fileKey: string) => [{ id: fileKey, source: 'upload' as const, kind: 'image' as const, fileKey, alt: 'Photo' }]
    const sent = await send(ayesha!, reading('ayesha', draftOf({ media: media('p1') })), { media: media('p1') })
    expect(sent.body.report.media).toMatchObject([{ fileKey: 'p1', source: 'upload' }])
    expect((await s.deps.on('media').findOne({ _id: 'p1' }))!.reportId).toBe(sent.body.report.id)
    const before = await s.deps.on('reports').countDocuments()
    expect((await send(ayesha!, reading('ayesha', draftOf({ media: media('p1') })), { media: media('p1') })).status).toBe(409)
    expect((await send(ayesha!, reading('ayesha', draftOf({ media: media('p2') })), { media: media('p2') })).status).toBe(409)
    expect(await s.deps.on('reports').countDocuments()).toBe(before)
  })
  it('stops after a few in an hour, and refused ones do not count', async () => {
    const b = await s.citizen('busy')
    for (let i = 0; i < 8; i++) await send(b, 'made-up', {}, `k${i}`)
    const answers = []
    for (let i = 0; i <= limits.reportsPerHour.most; i++) answers.push((await send(b, reading('busy'))).status)
    expect(answers).toEqual([201, 201, 201, 201, 201, 429])
  })
})

describe('two browsers', () => {
  it('one hears the other’s report, confirmation and comment without loading again', async () => {
    const mine = await listen(ayesha!)
    const { body: { report: sent } } = await send(bilal!, reading('bilal'))
    await expect.poll(mine.types).toEqual(expect.arrayContaining(['report', 'status']))
    expect(mine.heard.find((e) => e.type === 'report')).toMatchObject({ report: { id: sent.id, authorId: 'bilal' }, people: [{ id: 'bilal', name: 'Name bilal' }] })
    mine.close()

    const reader = await listen(ayesha!, sent.id)
    const elsewhere = await listen(s.guest)
    await ayesha!.put(`/reports/${sent.id}/confirm`)
    await say(bilal!, sent.id, 'The road is wet now.')
    await expect.poll(reader.types).toEqual(['counts', 'comment'])
    expect(reader.heard).toMatchObject([{ reportId: sent.id, confirmCount: 1, followerCount: 1 }, { comment: { body: 'The road is wet now.', authorId: 'bilal' }, people: [{ id: 'bilal' }] }])
    // Who confirmed is nobody's business.
    expect(JSON.stringify(reader.heard[0])).not.toContain('ayesha')
    expect(elsewhere.types()).toEqual([])
    reader.close(); elsewhere.close()
  })
  it('a hidden author stays hidden in what is announced', async () => {
    const guest = await listen(s.guest)
    const { body } = await send(await s.citizen('hina'), reading('hina'))
    expect(body.report.authorId).toBe('hina')
    await expect.poll(guest.types).toContain('report')
    expect(JSON.stringify(guest.heard)).not.toMatch(/"hina"|Name hina/)
    const reader = await listen(s.guest, body.report.id)
    await say(await s.citizen('hina'), body.report.id)
    await expect.poll(reader.types).toContain('comment')
    expect(JSON.stringify(reader.heard)).not.toMatch(/"hina"|Name hina/)
    guest.close(); reader.close()
  })
  it('a held report is heard by its author and moderators, and by nobody else', async () => {
    await s.deps.on('staff').insertMany([
      { _id: 'mod', staffNo: 'CP-0002', name: 'Mod', title: 'M', role: 'admin', departmentId: null, zoneId: null, workEmail: 'm@x.example', powers: ['moderation.review'], revokedAt: null },
      { _id: 'desk', staffNo: 'KWSC-1042', name: 'Desk', title: 'D', role: 'official', departmentId: 'kwsc', zoneId: 'z', workEmail: 'd@x.example', powers: [], revokedAt: null },
    ])
    const [author, stranger, desk, moderator] = [await listen(bilal!), await listen(ayesha!), await listen(await s.staff('desk')), await listen(await s.staff('mod'))]
    const { body: { report: sent } } = await send(bilal!, reading('bilal', draftOf(), unsure))
    expect(sent).toMatchObject({ status: 'submitted', triage: { verdict: 'review' } })
    await expect.poll(author.types).toEqual(['report'])
    await expect.poll(moderator.types).toEqual(['report', 'flag'])
    expect(await s.deps.on('flags').findOne({ targetId: sent.id })).toMatchObject({ by: 'ai', reason: 'unclear', state: 'open' })
    // Not found, rather than forbidden: a stranger does not learn that it exists.
    expect([(await ayesha!.put(`/reports/${sent.id}/follow`)).status, (await say(ayesha!, sent.id)).status, (await ayesha!.post('/flags', { kind: 'report', targetId: sent.id, reason: 'other' })).status]).toEqual([404, 404, 404])
    await new Promise((r) => setTimeout(r, 300))
    expect([stranger.types(), desk.types()]).toEqual([[], []])
    expect((await stored(sent.id)).status).toBe('submitted')
    expect(await s.deps.on('notifications').countDocuments({ reportId: sent.id })).toBe(0)
    for (const x of [author, stranger, desk, moderator]) x.close()
  })
  it('an unsure AI is asked about by the setting, not by the browser', async () => {
    const shaky = triageOf({ category: { value: 'water', confidence: 0.4, reasons: [], alternatives: [] } })
    const { body } = await send(bilal!, reading('bilal', draftOf(), shaky))
    expect(await stored(body.report.id)).toMatchObject({ visibility: 'held' })
    expect(await s.deps.on('flags').findOne({ targetId: body.report.id })).toMatchObject({ reason: 'unsure', confidence: 0.4 })
  })
  it('neighbours who follow the area are warned of what is serious', async () => {
    const { body } = await send(bilal!, reading('bilal'))
    await expect.poll(() => s.deps.on('notifications').find({ reportId: body.report.id, kind: 'area_alert' }).toArray().then((n) => n.map((x) => x.recipientId).sort())).toEqual(['ayesha', 'near'])
  })
})

/* ---------- Confirming, saving, following ---------- */

describe('confirming', () => {
  it('counts once, however fast it is pressed', async () => {
    const id = await report('bilal')
    const answers = await Promise.all(Array.from({ length: 6 }, () => ayesha!.put(`/reports/${id}/confirm`)))
    expect(answers.map((a) => a.status)).toEqual(Array(6).fill(200))
    expect((await stored(id)).confirmCount).toBe(6)
    expect((await ayesha!.put(`/reports/${id}/confirm`)).body).toEqual({ confirmCount: 6, followerCount: 1 })
    await Promise.all(Array.from({ length: 4 }, () => ayesha!.delete(`/reports/${id}/confirm`)))
    expect((await stored(id)).confirmCount).toBe(5)
    expect(await s.deps.on('engagements').countDocuments({ targetId: id })).toBe(0)
  })
  it('is right when many people do it together', async () => {
    const id = await report('bilal')
    const people = await Promise.all(['ayesha', 'hina', 'near', 'leaver', 'busy'].map((p) => s.citizen(p)))
    await Promise.all(people.map((p) => p.put(`/reports/${id}/confirm`)))
    expect((await stored(id)).confirmCount).toBe(10)
  })
  it('is not for one’s own report, or for one that is closed', async () => {
    const [own, closed] = [await report('ayesha'), await report('bilal', { status: 'resolved' })]
    expect([(await ayesha!.put(`/reports/${own}/confirm`)).status, (await ayesha!.put(`/reports/${closed}/confirm`)).status, (await ayesha!.put('/reports/KHI-none/confirm')).status]).toEqual([403, 409, 404])
    expect([(await stored(own)).confirmCount, (await stored(closed)).confirmCount]).toEqual([5, 5])
  })
  it('following is counted, saving is private', async () => {
    const id = await report('bilal')
    const heard = s.events.length
    expect((await ayesha!.put(`/reports/${id}/save`)).body).toEqual({ confirmCount: 5, followerCount: 1 })
    expect(s.events).toHaveLength(heard)
    expect((await ayesha!.put(`/reports/${id}/follow`)).body.followerCount).toBe(2)
    expect((await ayesha!.delete(`/reports/${id}/follow`)).body.followerCount).toBe(1)
    expect((await ayesha!.get('/me/community')).body.engagement.saved).toContain(id)
  })
})

/* ---------- Comments ---------- */

describe('comments', () => {
  it('are checked, kept once, and told to whoever was answered', async () => {
    const id = await report('bilal')
    const own = randomUUID()
    const post = () => ayesha!.post(`/reports/${id}/comments`, { id: own, body: ' Same here. ' }, { 'idempotency-key': own })
    expect([await post(), await post()].map((r) => r.body.comment)).toEqual(Array(2).fill(expect.objectContaining({ id: own, body: 'Same here.', authorId: 'ayesha' })))
    expect(await s.deps.on('comments').countDocuments({ reportId: id })).toBe(1)
    expect(await s.deps.on('notifications').findOne({ recipientId: 'bilal', reportId: id })).toMatchObject({ kind: 'reply', title: 'Name ayesha commented on your report' })
    const answer = await say(bilal!, id, 'Thank you.', { parentId: own })
    // An answer to an answer stays in the same thread.
    expect((await say(ayesha!, id, 'Welcome.', { parentId: answer.body.comment.id })).body.comment.parentId).toBe(own)
    expect(await s.deps.on('notifications').findOne({ recipientId: 'ayesha', reportId: id })).toMatchObject({ kind: 'reply', title: 'Name bilal replied to you', body: 'Thank you.' })
    expect([(await say(ayesha!, id, '  ')).status, (await say(ayesha!, id, 'My number is 0300 1234567')).status, (await say(ayesha!, id, 'x'.repeat(401))).status, (await say(ayesha!, id, 'Where?', { parentId: 'elsewhere' })).status]).toEqual([400, 400, 400, 404])
  })
  it('cannot be written over by someone who knows their id', async () => {
    const id = await report('bilal')
    const { body } = await say(ayesha!, id, 'Mine.')
    expect((await bilal!.post(`/reports/${id}/comments`, { id: body.comment.id, body: 'Not yours.' })).status).toBe(409)
    expect((await s.deps.on('comments').findOne({ _id: body.comment.id }))!.body).toBe('Mine.')
  })
  it('are taken back and put back by their author, and others hear it without the words', async () => {
    const id = await report('bilal')
    const { body: { comment } } = await say(ayesha!, id, 'Something hasty.')
    const reader = await listen(bilal!, id)
    expect([(await bilal!.delete(`/comments/${comment.id}`)).status, (await bilal!.post(`/comments/${comment.id}/restore`)).status]).toEqual([404, 404])
    expect((await ayesha!.delete(`/comments/${comment.id}`)).status).toBe(204)
    await expect.poll(() => reader.heard.at(-1)).toMatchObject({ comment: { id: comment.id, deleted: true, body: '' } })
    expect((await ayesha!.post(`/comments/${comment.id}/restore`)).status).toBe(204)
    await expect.poll(() => reader.heard.at(-1)).toMatchObject({ comment: { id: comment.id, body: 'Something hasty.' } })
    reader.close()
  })
  it('with an insult wait for a moderator, unless that is switched off', async () => {
    const id = await report('bilal')
    const { body: { comment } } = await say(ayesha!, id, 'These idiots never come.')
    await expect.poll(() => s.deps.on('flags').findOne({ targetId: comment.id })).toMatchObject({ kind: 'comment', by: 'ai', reason: 'insult', state: 'open' })
    // It is told a moment after it is saved.
    await expect.poll(() => s.events.find((e) => e.event.type === 'flag' && e.event.flag.targetId === comment.id)?.to).toEqual(['moderators'])
    await s.deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, readComments: false }, changedBy: 'x', at: 1 })
    const quiet = await say(ayesha!, id, 'Idiots, all of them.')
    await new Promise((r) => setTimeout(r, 300))
    expect(await s.deps.on('flags').countDocuments({ targetId: quiet.body.comment.id })).toBe(0)
    await s.deps.on('platform').deleteMany()
  })
  it('are helpful to others, not to their author', async () => {
    const id = await report('bilal')
    const { body: { comment } } = await say(ayesha!, id)
    expect((await ayesha!.put(`/comments/${comment.id}/helpful`)).status).toBe(403)
    await Promise.all([bilal!.put(`/comments/${comment.id}/helpful`), bilal!.put(`/comments/${comment.id}/helpful`)])
    expect((await bilal!.put(`/comments/${comment.id}/helpful`)).body).toEqual({ helpfulCount: 1 })
    expect((await bilal!.delete(`/comments/${comment.id}/helpful`)).body).toEqual({ helpfulCount: 0 })
  })
})

/* ---------- Answers, flags, appeals, requests ---------- */

describe('the last word', () => {
  it('on a repair belongs to its author, once', async () => {
    const id = await report('ayesha', { status: 'resolved' })
    const answer = (b: Browser, body: object) => b.post(`/reports/${id}/answer`, { id: randomUUID(), ...body })
    expect([(await answer(bilal!, { fixed: true })).status, (await answer(ayesha!, { fixed: false })).status]).toEqual([403, 400])
    const both = await Promise.all([answer(ayesha!, { fixed: false, note: 'The far end still leaks.' }), answer(ayesha!, { fixed: true })])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    const kept = await stored(id)
    expect(kept).toMatchObject({ version: 2, history: [{}, { by: 'citizen' }] })
    expect(['assigned', 'confirmed']).toContain(kept.status)
    expect(s.events.at(-1)).toMatchObject({ to: ['public'], event: { type: 'status', reportId: id, event: { by: 'citizen' } } })
  })
  it('a flag is raised once by each person, and asking again is no mistake', async () => {
    const id = await report('bilal')
    const flag = (b: Browser, more: object = {}) => b.post('/flags', { kind: 'report', targetId: id, reason: 'false', ...more })
    expect([(await flag(ayesha!)).status, (await flag(ayesha!)).status, (await flag(await s.citizen('near'))).status]).toEqual([204, 204, 204])
    expect(await s.deps.on('flags').countDocuments({ targetId: id })).toBe(2)
    expect([(await flag(ayesha!, { by: 'bilal' })).status, (await flag(ayesha!, { reason: 'unsure' })).status, (await flag(s.guest)).status, (await flag(ayesha!, { targetId: 'nothing' })).status]).toEqual([400, 400, 401, 404])
  })
  it('an appeal is for the author, once, and in time', async () => {
    const at = Date.now()
    const refused = (authorId: string, when = at) => report(authorId, { status: 'rejected', visibility: 'refused', history: [{ id: `r${when}`, status: 'rejected', at: when, by: 'moderator' }] })
    const [mine, old, theirs, open] = [await refused('ayesha'), await refused('ayesha', at - 15 * 86_400_000), await refused('bilal'), await report('ayesha')]
    const appeal = (reportId: string, body = 'It stands on the public footpath.') => ayesha!.post('/appeals', { reportId, body })
    expect([(await appeal(mine, 'short')).status, (await appeal(old)).status, (await appeal(theirs)).status, (await appeal(open)).status]).toEqual([400, 409, 404, 409])
    const both = await Promise.all([appeal(mine), appeal(mine)])
    expect(both.map((r) => r.status).sort()).toEqual([201, 409])
    expect((await ayesha!.get('/me/appeals')).body.appeals).toMatchObject([{ reportId: mine, citizenId: 'ayesha' }])
  })
  it('a request for staff access needs no account, and the newest one counts', async () => {
    const ask = (more: object = {}) => s.guest.post('/staff-requests', { name: 'Danyal Rehmani', staffNo: 'KWSC-1163', email: 'danyal@kwsc.example', title: 'Night desk', departmentId: 'kwsc', ...more })
    expect([(await ask()).status, (await ask({ email: 'new@kwsc.example' })).status]).toEqual([204, 204])
    expect(await s.deps.on('staffRequests').find({ staffNo: 'KWSC-1163' }).toArray()).toMatchObject([{ email: 'new@kwsc.example', state: 'open' }])
    expect(await ask({ staffNo: '12' })).toMatchObject({ status: 400, body: { fields: { staffNo: expect.any(String) } } })
    expect((await ask({ decision: { approved: true } })).status).toBe(400)
    expect((await ask({ departmentId: 'nobody' })).status).toBe(400)
  })
})

/* ---------- One's own things ---------- */

const place = (id: string, position: [number, number]) => ({ id, name: id, area: 'Lyari', position, kind: 'home' })
const commute = { name: 'Work', kind: 'work', from: place('a', [24.92, 67.09]), to: place('b', [24.86, 67.0]), by: 'car', days: [1, 1, 2], leaveAt: '08:15', alerts: { on: true, delay: 10, water: true, reports: true } }
const journey = (more: object = {}) => ({ id: randomUUID(), from: commute.from, to: commute.to, by: 'car', startedAt: Date.now() - 3_600_000, minutes: 30, expected: 28, usualWay: 35, km: 11, via: ['Shahrah-e-Faisal'], avoided: [], ...more })

describe('one’s own things', () => {
  it('a guest has none, and is told so quietly where that is no mistake', async () => {
    expect((await s.guest.get('/me/community')).body).toEqual({ citizen: null, engagement: { confirmed: [], saved: [], followed: [], helpful: [] }, notifications: [] })
    expect((await (await s.staff('desk')).get('/me/community')).body.citizen).toBeNull()
  })
  it('a profile changes only in what may change, and only to what is on the lists', async () => {
    expect((await ayesha!.patch('/me', { bio: ' Teacher ', homeArea: 'Lyari', interests: ['road', 'road'] })).body.citizen).toMatchObject({ id: 'ayesha', bio: 'Teacher', homeArea: 'Lyari', interests: ['road'], name: 'Name ayesha' })
    const bad = [{ joinedAt: 1 }, { suspension: null }, { id: 'bilal' }, { homeArea: 'Lahore' }, { interests: ['nothing'] }, { name: '1' }, { bio: 'Call 0300 1234567' }, { onboarded: false }, {}]
    for (const change of bad) expect([change, (await ayesha!.patch('/me', change)).status]).toEqual([change, 400])
  })
  it('notifications are marked by the person they are for', async () => {
    await s.deps.on('notifications').insertOne({ _id: 'n-bilal', recipientId: 'bilal', kind: 'status', title: 'T', body: 'B', createdAt: 1, read: false })
    await ayesha!.post('/me/notifications/read', { ids: ['n-bilal'], read: true })
    expect((await s.deps.on('notifications').findOne({ _id: 'n-bilal' }))!.read).toBe(false)
    await bilal!.post('/me/notifications/read', { ids: ['n-bilal'], read: true })
    expect((await s.deps.on('notifications').findOne({ _id: 'n-bilal' }))!.read).toBe(true)
  })
  it('commutes and journeys are seen and changed by nobody else', async () => {
    expect((await ayesha!.put('/me/commutes/c1', commute)).status).toBe(204)
    expect((await ayesha!.put('/me/commutes/c1', { ...commute, name: 'New name' })).status).toBe(204)
    expect((await ayesha!.get('/me/commutes')).body.commutes).toMatchObject([{ id: 'c1', ownerId: 'ayesha', name: 'New name', days: [1, 2] }])
    expect((await ayesha!.get('/me/commutes')).body.commutes[0]).not.toHaveProperty('nextDueAt')
    expect([(await bilal!.put('/me/commutes/c1', commute)).status, (await bilal!.delete('/me/commutes/c1')).status, (await bilal!.get('/me/commutes')).body.commutes]).toEqual([404, 404, []])
    expect((await ayesha!.put('/me/commutes/c2', { ...commute, ownerId: 'bilal' })).status).toBe(400)
    expect((await ayesha!.put('/me/commutes/c2', { ...commute, to: commute.from })).status).toBe(400)
    expect((await ayesha!.put('/me/commutes/c2', { ...commute, leaveAt: '25:00' })).status).toBe(400)

    const trip = journey()
    expect([(await ayesha!.post('/me/journeys', trip)).status, (await ayesha!.post('/me/journeys', trip)).status]).toEqual([204, 204])
    expect((await ayesha!.get('/me/journeys')).body.journeys).toMatchObject([{ id: trip.id, ownerId: 'ayesha', minutes: 30 }])
    expect([(await bilal!.post('/me/journeys', trip)).status, (await ayesha!.post('/me/journeys', journey({ startedAt: 5 }))).status]).toEqual([409, 400])
    await bilal!.delete('/me/journeys')
    expect((await ayesha!.get('/me/journeys')).body.journeys).toHaveLength(1)
    await ayesha!.delete('/me/journeys')
    expect((await ayesha!.get('/me/journeys')).body.journeys).toEqual([])
    expect((await ayesha!.delete('/me/commutes/c1')).status).toBe(204)
    for (const path of ['/me/appeals', '/me/commutes', '/me/journeys', '/me/export']) expect([(await s.guest.get(path)).status, (await (await s.staff('mod')).get(path)).status]).toEqual([401, 403])
  })
})

describe('a shorter memory', () => {
  it('reaches journeys that were saved under a longer one', async () => {
    const { deps } = s
    const days = (n: number) => Date.now() - n * 86_400_000
    const b = await s.citizen('near')
    for (const n of [10, 100]) await b.post('/me/journeys', journey({ startedAt: days(n) }))
    await deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, journeyDays: 30 }, changedBy: 'x', at: 1 })
    expect((await b.get('/me/journeys')).body.journeys).toHaveLength(1)
    expect([await forgetOldJourneys(deps), await forgetOldJourneys(deps)]).toEqual([1, 0])
    expect(await deps.on('journeys').countDocuments({ ownerId: 'near' })).toBe(1)
    await deps.on('platform').deleteMany()
  })
})

describe('a paused account', () => {
  it('can read and hide its name, and take part in nothing', async () => {
    const b = await s.citizen('paused')
    const id = await report('bilal')
    const resolved = await report('paused', { status: 'resolved' })
    const tries = [
      await send(b, reading('paused')), await b.put(`/reports/${id}/confirm`), await b.put(`/reports/${id}/save`), await b.put(`/reports/${id}/follow`), await say(b, id),
      await b.post(`/reports/${resolved}/answer`, { id: randomUUID(), fixed: true }), await b.post('/flags', { kind: 'report', targetId: id, reason: 'false' }), await b.post('/appeals', { reportId: resolved, body: 'Please look at this again.' }), await b.patch('/me', { bio: 'Look at me' }),
    ]
    expect(tries.map((t) => t.status)).toEqual(Array(9).fill(403))
    expect((await b.get('/me/community')).body.citizen.suspension.reason).toBe('x')
    expect((await b.patch('/me', { hideName: true })).status).toBe(200)
  })
  it('staff cannot act as citizens either', async () => {
    const id = await report('bilal')
    const desk = await s.staff('desk')
    expect([(await desk.put(`/reports/${id}/confirm`)).status, (await say(desk, id)).status, (await desk.patch('/me', { bio: 'x' })).status]).toEqual([403, 403, 403])
  })
})

describe('leaving', () => {
  it('takes everything along, and leaves only public words by a former member', async () => {
    const { deps } = s
    const b = await s.citizen('leaver')
    const [own, followed] = [await report('leaver'), await report('bilal')]
    await deps.on('identities').insertOne({ _id: 'i-leaver', citizenId: 'leaver', kind: 'email', valueHash: 'h', value: lock('a'.repeat(40), 'contact', 'leaver@example.com'), at: 1 })
    await b.put(`/reports/${followed}/follow`)
    await b.put(`/reports/${followed}/confirm`)
    const { body: { comment } } = await say(b, followed, 'Goodbye.')
    await b.put('/me/commutes/leaver-1', commute)
    await b.post('/me/journeys', journey())
    await deps.on('pushSubscriptions').insertOne({ _id: 'ps', citizenId: 'leaver', endpoint: 'https://push.example/1', keys: { p256dh: '', auth: '' }, at: 1 })

    const { body: all, headers } = await b.get('/me/export')
    expect(headers.get('content-disposition')).toContain('attachment')
    expect(all).toMatchObject({ profile: { id: 'leaver' }, contacts: [{ kind: 'email', value: 'leaver@example.com' }], reports: [{ id: own }], comments: [{ id: comment.id }], activity: { followed: [followed], confirmed: expect.arrayContaining([followed]) }, commutes: [{ id: 'leaver-1' }], journeys: [{}] })
    expect(JSON.stringify(all)).not.toMatch(/"valueHash"|"visibility"/)

    const other = await s.citizen('leaver')
    expect((await b.delete('/me')).status).toBe(204)
    expect((await other.get('/me/community')).body.citizen).toBeNull()
    const left = await Promise.all([deps.on('citizens').countDocuments({ _id: 'leaver' }), deps.on('identities').countDocuments({ citizenId: 'leaver' }), deps.on('sessions').countDocuments({ subjectId: 'leaver' }), deps.on('engagements').countDocuments({ citizenId: 'leaver' }), deps.on('commutes').countDocuments({ ownerId: 'leaver' }), deps.on('journeys').countDocuments({ ownerId: 'leaver' }), deps.on('notifications').countDocuments({ recipientId: 'leaver' }), deps.on('pushSubscriptions').countDocuments({ citizenId: 'leaver' })])
    expect(left).toEqual(Array(8).fill(0))
    expect(await stored(followed)).toMatchObject({ followerCount: 1, confirmCount: 6 })
    // The words stay, and lead to nobody.
    expect((await s.guest.get(`/reports/${own}`)).body).toMatchObject({ report: { id: own, authorId: expect.stringMatching(/^hidden-/) }, people: [] })
    expect((await s.guest.get(`/reports/${followed}/comments`)).body.comments).toMatchObject([{ body: 'Goodbye.', authorId: expect.stringMatching(/^hidden-/) }])
  })
})
