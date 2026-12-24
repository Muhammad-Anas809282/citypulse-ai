import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultRules, defaultSettings } from '@/domain/platform'
import { unlock } from '../src/core/crypto'
import type { StaffDoc } from '../src/core/docs'
import { limits } from '../src/core/limits'
import { newSecret, stepOf, toBase32, totpAt } from '../src/modules/auth/totp'
import { createMail } from '../src/modules/mailer'
import { readReportFor } from '../src/modules/ai/index'
import { seedDemo } from '../src/seed/index'
import { openServer, type Browser } from './harness'

let s: Awaited<ReturnType<typeof openServer>>
/** The same server as it runs for real: codes go by email, and administrators need their phone. */
let strict: Awaited<ReturnType<typeof openServer>>
beforeAll(async () => { [s, strict] = [await openServer(), await openServer({ CODES: 'email' })] })
afterAll(async () => { await s?.close(); await strict?.close() })
// Every test starts with nobody counted against. The limits have tests of their own.
beforeEach(async () => { for (const x of [s, strict]) { x.at(null); await x.deps.on('limits').deleteMany() } })

const staff = (id: string, staffNo: string, more: Partial<StaffDoc> = {}): StaffDoc => ({ _id: id, staffNo, name: `Name ${id}`, title: 'Desk', role: 'official', departmentId: 'kwsc', zoneId: 'z', workEmail: `${id}@kwsc.example`, powers: [], revokedAt: null, ...more })
const MIN = 60_000
const other = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')

const askFor = async (email: string, b: Browser = s.guest) => (await b.post<{ demoCode: string }>('/auth/codes', { email })).body.demoCode
/** A new person, from the first letter to the first page. */
async function join(email: string, name = 'Sadia Noor', b = s.browser()) {
  const { body } = await b.post('/auth/verify', { email, code: await askFor(email, b) })
  const made = await b.post('/auth/register', { proof: body.proof, name })
  return { b, proof: body.proof as string, made, id: made.body.citizen?.id as string }
}

describe('joining and signing in', () => {
  it('goes from an address to an account, and the next time straight in', async () => {
    const { b, made, id } = await join('Sadia@Example.com ')
    expect(made).toMatchObject({ status: 201, body: { citizen: { name: 'Sadia Noor', onboarded: false }, notifications: [{ title: 'Welcome to CityPulse AI' }] } })
    expect((await b.get('/auth/me')).body).toEqual({ role: 'citizen', accountId: id, officialId: null, adminId: null, staffSince: 0 })
    const phone = s.browser()
    expect((await phone.post('/auth/verify', { email: 'sadia@example.com', code: await askFor('sadia@example.com', phone) })).body).toEqual({ accountId: id })
    expect((await phone.get('/auth/me')).body.accountId).toBe(id)
  })
  it('keeps the address locked away, and every code only as a hash', async () => {
    const code = await askFor('locked@example.com')
    await join('kept@example.com')
    const row = (await s.deps.on('identities').find().toArray()).find((i) => unlock('a'.repeat(40), 'contact', i.value) === 'kept@example.com')
    expect(row).toMatchObject({ kind: 'email' })
    const everything = JSON.stringify([await s.deps.on('identities').find().toArray(), await s.deps.on('codes').find().toArray(), await s.deps.on('citizens').find().toArray()])
    expect(everything).not.toMatch(/example\.com/)
    expect(everything).not.toContain(`"${code}"`)
  })
  it('makes no account without a proof, with a changed one, or twice with one', async () => {
    const { proof } = await join('once@example.com')
    const people = () => s.deps.on('citizens').countDocuments()
    const before = await people()
    const again = (sent: string) => s.browser().post('/auth/register', { proof: sent, name: 'Second' })
    expect([(await again(proof)).status, (await again(`${proof.slice(0, -4)}AAAA`)).status, (await again('nothing')).status, (await s.browser().post('/auth/register', { name: 'No proof' })).status]).toEqual([409, 409, 409, 400])
    expect(await people()).toBe(before)
  })
  it('gives one address one account, also when two browsers finish together', async () => {
    const proofs: string[] = []
    for (let i = 0; i < 2; i++) proofs.push((await s.guest.post('/auth/verify', { email: 'race@example.com', code: await askFor('race@example.com') })).body.proof)
    const made = await Promise.all(proofs.map((proof) => s.browser().post('/auth/register', { proof, name: 'Racer' })))
    expect(made.map((m) => m.status).sort()).toEqual([201, 409])
    expect(await s.deps.on('citizens').countDocuments({ name: 'Racer' })).toBe(1)
  })
  it('lets the proof run out, and refuses a name that is none', async () => {
    const { body: { proof } } = await s.guest.post('/auth/verify', { email: 'slow@example.com', code: await askFor('slow@example.com') })
    expect(await s.guest.post('/auth/register', { proof, name: 'R2D2' })).toMatchObject({ status: 400, body: { message: 'A name cannot contain numbers.' } })
    s.at(Date.now() + 16 * MIN)
    expect((await s.guest.post('/auth/register', { proof, name: 'Slow' })).status).toBe(409)
  })
  it('makes no new accounts while they are switched off, but still lets members in', async () => {
    const { id } = await join('member@example.com')
    const { body: { proof } } = await s.guest.post('/auth/verify', { email: 'late@example.com', code: await askFor('late@example.com') })
    await s.deps.on('platform').insertOne({ _id: 'platform', version: 1, rules: defaultRules, settings: { ...defaultSettings, signUps: false }, changedBy: 'x', at: 1 })
    expect(await s.guest.post('/auth/register', { proof, name: 'Late' })).toMatchObject({ status: 403, body: { message: expect.stringContaining('switched off') } })
    expect((await s.browser().post('/auth/verify', { email: 'member@example.com', code: await askFor('member@example.com') })).body.accountId).toBe(id)
    await s.deps.on('platform').deleteMany()
  })
})

describe('a code', () => {
  const verify = (email: string, code: string) => s.browser().post('/auth/verify', { email, code })
  it('allows three tries, and then not even the right one', async () => {
    const code = await askFor('three@example.com')
    const tries = [await verify('three@example.com', other(code)), await verify('three@example.com', other(code)), await verify('three@example.com', other(code)), await verify('three@example.com', code)]
    expect(tries.map((t) => [t.status, t.body.code, t.body.fields?.left])).toEqual([[400, 'wrong_code', '2'], [400, 'wrong_code', '1'], [400, 'wrong_code', '0'], [400, 'wrong_code', '0']])
  })
  it('does not give more tries to guesses that come together', async () => {
    const code = await askFor('many@example.com')
    const wrong = Array.from({ length: 12 }, (_, i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, '0'))
    const lefts = (await Promise.all(wrong.map((w) => verify('many@example.com', w)))).map((r) => r.body.fields.left).sort()
    // Two were told that tries were left. All others met a dead code.
    expect(lefts.filter((l) => l !== '0')).toEqual(['1', '2'])
    expect((await verify('many@example.com', code)).status).toBe(400)
  })
  it('works once, also when it is sent twice at once', async () => {
    const code = await askFor('twice@example.com')
    const both = await Promise.all([verify('twice@example.com', code), verify('twice@example.com', code)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 400])
    expect((await verify('twice@example.com', code)).status).toBe(400)
  })
  it('dies after five minutes, and when a newer one is made', async () => {
    const old = await askFor('old@example.com')
    s.at(Date.now() + 5 * MIN + 1)
    expect((await verify('old@example.com', old)).status).toBe(400)
    const first = await askFor('old@example.com')
    const second = await askFor('old@example.com')
    if (first !== second) expect((await verify('old@example.com', first)).status).toBe(400)
    expect((await verify('old@example.com', second)).status).toBe(200)
  })
  it('belongs to one address', async () => {
    const code = await askFor('mine@example.com')
    await askFor('yours@example.com')
    const { status, body } = await verify('yours@example.com', code)
    expect([status, body.code]).toEqual([400, 'wrong_code'])
  })
  it('is asked for only so often, by person and by network', async () => {
    const ask = async (email: string) => (await s.guest.post('/auth/codes', { email })).status
    expect([await ask('a@example.com'), await ask('a@example.com'), await ask('a@example.com'), await ask('A@example.com')]).toEqual([200, 200, 200, 429])
    const rest = []
    for (let i = 4; i < limits.codePerNetwork.most + 1; i++) rest.push(await ask(`n${i}@example.com`))
    expect([rest.at(-2), rest.at(-1)]).toEqual([200, 429])
  })
  it('stops a network that keeps guessing', async () => {
    const answers = []
    for (let i = 0; i <= limits.verifyPerNetwork.most; i++) answers.push((await verify('nobody@example.com', '000000')).status)
    expect([answers.at(-2), answers.at(-1)]).toEqual([400, 429])
  })
})

describe('what a stranger can learn', () => {
  it('is nothing: known and unknown addresses get the same answer and the same letter', async () => {
    const { mails, guest, deps } = strict
    await deps.on('identities').insertOne({ _id: 'i1', citizenId: 'c1', kind: 'email', valueHash: (await import('../src/core/crypto')).hashOf('a'.repeat(40), 'contact', 'known@example.com'), value: '', at: 1 })
    const [known, unknown] = [await guest.post('/auth/codes', { email: 'known@example.com' }), await guest.post('/auth/codes', { email: 'unknown@example.com' })]
    expect([known.status, known.body]).toEqual([200, {}])
    expect([unknown.status, unknown.body]).toEqual([known.status, known.body])
    const letters = mails.slice(-2).map((m) => ({ ...m, to: '', text: m.text.replace(/\d{6}/, 'N') }))
    expect(letters[0]).toEqual(letters[1])
    expect(JSON.stringify(strict.log.mock.calls)).not.toMatch(/example\.com|\b\d{6}\b/)
  })
  it('sees a code on screen only where that was asked for', async () => {
    expect((await s.guest.post('/auth/codes', { email: 'x@example.com' })).body.demoCode).toMatch(/^\d{6}$/)
    expect((await strict.guest.post('/auth/codes', { email: 'x@example.com' })).body).not.toHaveProperty('demoCode')
  })
  it('hears plainly when no letter could be sent', async () => {
    vi.spyOn(strict.deps.mail, 'send').mockRejectedValueOnce(new Error('down'))
    expect(await strict.guest.post('/auth/codes', { email: 'y@example.com' })).toMatchObject({ status: 503, body: { code: 'not_ready' } })
  })
})

describe('a session', () => {
  it('has a cookie that scripts and other sites cannot use', async () => {
    const { made } = await join('cookie@example.com')
    const set = made.headers.getSetCookie()[0]!
    expect(set).toMatch(/^citypulse=[\w-]{43};/)
    expect(set).toMatch(/HttpOnly/i)
    expect(set).toMatch(/SameSite=Lax/i)
    expect(set).toMatch(/Path=\//)
    const real = await openServer({ NODE_ENV: 'production', CODES: 'email', PROXY_SECRET: 'p'.repeat(20), RESEND_API_KEY: 'k', MAIL_FROM: 'f', R2_ENDPOINT: 'e', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'i', R2_SECRET_ACCESS_KEY: 's' })
    try {
      await real.guest.post('/auth/codes', { email: 'real@example.com' })
      const { body } = await real.guest.post('/auth/verify', { email: 'real@example.com', code: real.mails[0]!.text.match(/\d{6}/)![0] })
      const cookie = (await real.guest.post('/auth/register', { proof: body.proof, name: 'Real' })).headers.getSetCookie()[0]!
      expect(cookie).toMatch(/^__Host-citypulse=/)
      expect(cookie).toMatch(/; Secure/)
      expect(cookie).not.toMatch(/Domain/i)
    } finally {
      await real.close()
    }
  })
  it('ends when someone else signs in on the same browser', async () => {
    const { b, id } = await join('first@example.com')
    const before = b.cookie()
    const second = await join('second@example.com', 'Second Person', b)
    expect(second.id).not.toBe(id)
    expect((await b.get('/auth/me')).body.accountId).toBe(second.id)
    expect((await s.browser(before).get('/auth/me')).body.accountId).toBeNull()
  })
  it('ends on the server, not only in the browser', async () => {
    const { b } = await join('leaving@example.com')
    const kept = b.cookie()
    expect((await b.post('/auth/sign-out')).status).toBe(204)
    expect(b.cookie()).toBe('')
    expect((await s.browser(kept).get('/auth/me')).body.accountId).toBeNull()
  })
  it('ends everywhere when that is asked, and says so to the other devices', async () => {
    const { b, id } = await join('two-phones@example.com')
    const phone = await s.citizen(id)
    expect((await b.post('/auth/sign-out-everywhere')).status).toBe(204)
    expect((await phone.get('/auth/me')).body.accountId).toBeNull()
    expect(s.events.at(-1)).toEqual({ to: [`citizen:${id}`], event: { type: 'access-ended' } })
    expect((await s.guest.post('/auth/sign-out-everywhere')).status).toBe(401)
  })
  it('is not touched by another website', async () => {
    const { b, id } = await join('csrf@example.com')
    const send = (path: string, headers: Record<string, string>) => fetch(`${s.url}/api/v1${path}`, { method: 'POST', headers: { cookie: b.cookie(), ...headers } })
    expect((await send('/auth/sign-out', { origin: 'https://evil.example', 'x-citypulse': '1' })).status).toBe(403)
    expect((await send('/auth/sign-out', { origin: 'http://localhost:5180' })).status).toBe(403)
    expect((await b.get('/auth/me')).body.accountId).toBe(id)
  })
})

describe('staff', () => {
  beforeAll(async () => {
    for (const x of [s, strict]) await x.deps.on('staff').insertMany([staff('imran', 'KWSC-1042'), staff('gone', 'KWSC-1043', { revokedAt: 5 }), staff('sana', 'CP-0001', { role: 'admin', departmentId: null, zoneId: null, workEmail: 'sana@citypulse.example', powers: ['people.manage'] })])
  })
  const sentCode = () => strict.mails.at(-1)!.text.match(/\d{6}/)![0]
  const signs = async (x: typeof s) => (await x.deps.on('auditLog').find().sort({ number: 1 }).toArray()).map((a) => `${a.actor}: ${a.action}`)

  it('get a code at the address on file, and coming and going is written down', async () => {
    const b = strict.browser()
    expect((await b.post('/auth/staff/codes', { staffNo: 'kwsc-1042' })).body).toEqual({ sentTo: 'i•••••@kwsc.example' })
    expect(strict.mails.at(-1)!.to).toBe('imran@kwsc.example')
    expect((await b.post('/auth/staff/verify', { staffNo: 'KWSC-1042', code: sentCode() })).body).toEqual({ officialId: 'imran' })
    expect((await b.get('/auth/me')).body).toMatchObject({ role: 'official', officialId: 'imran', accountId: null, staffSince: expect.any(Number) })
    await b.post('/auth/sign-out')
    expect((await b.get('/auth/me')).body.officialId).toBeNull()
    expect(await signs(strict)).toEqual(['Name imran: Signed in', 'Name imran: Signed out'])
  })
  it('without access, or without a number we know, get no code', async () => {
    const before = strict.mails.length
    expect(await strict.guest.post('/auth/staff/codes', { staffNo: 'KWSC-1043' })).toMatchObject({ status: 403, body: { code: 'revoked' } })
    expect(await strict.guest.post('/auth/staff/codes', { staffNo: 'KWSC-9999' })).toMatchObject({ status: 404, body: { code: 'unknown_staff' } })
    expect(strict.mails).toHaveLength(before)
  })
  it('who lose access between the code and the desk stay outside, and at the desk are out at once', async () => {
    const { deps } = s
    const b = s.browser()
    const { body } = await b.post('/auth/staff/codes', { staffNo: 'KWSC-1042' })
    await deps.on('staff').updateOne({ _id: 'imran' }, { $set: { revokedAt: 1 } })
    expect((await b.post('/auth/staff/verify', { staffNo: 'KWSC-1042', code: body.demoCode })).status).toBe(403)
    await deps.on('staff').updateOne({ _id: 'imran' }, { $set: { revokedAt: null } })
    const desk = await s.staff('imran')
    expect((await desk.get('/auth/me')).body.officialId).toBe('imran')
    await deps.on('staff').updateOne({ _id: 'imran' }, { $set: { revokedAt: 1 } })
    expect((await desk.get('/auth/me')).body.officialId).toBeNull()
    await deps.on('staff').updateOne({ _id: 'imran' }, { $set: { revokedAt: null } })
  })
  it('are signed out when their hours are over', async () => {
    const desk = await s.staff('imran')
    s.at(Date.now() + (defaultSettings.staffHours * 60 + 1) * MIN)
    expect((await desk.get('/auth/me')).body.officialId).toBeNull()
  })
  it('do local work without a phone, but only where codes are on screen', async () => {
    const b = s.browser()
    const { body } = await b.post('/auth/staff/codes', { staffNo: 'CP-0001' })
    expect((await b.post('/auth/staff/verify', { staffNo: 'CP-0001', code: body.demoCode })).body).toEqual({ adminId: 'sana' })
  })
  it('who run the platform set up an authenticator first, and need it ever after', async () => {
    const { deps } = strict
    const start = Math.floor(Date.now() / 30_000) * 30_000 + 1000
    strict.at(start)
    const first = async (b: Browser) => {
      await b.post('/auth/staff/codes', { staffNo: 'CP-0001' })
      return (await b.post('/auth/staff/verify', { staffNo: 'CP-0001', code: sentCode() })).body
    }
    const b = strict.browser()
    const begun = await first(b)
    expect(begun).toEqual({ next: 'enrol', pass: expect.any(String) })
    expect((await b.get('/auth/me')).body.adminId).toBeNull()
    const { body: setup } = await b.post('/auth/staff/totp/start', { pass: begun.pass })
    expect(setup).toMatchObject({ secret: expect.stringMatching(/^[A-Z2-7]{32}$/), link: expect.stringContaining('otpauth://totp/') })
    const now = () => Math.floor(deps.now() / 30_000)
    // The pass from before the app was shown a key confirms nothing.
    expect((await b.post('/auth/staff/totp/confirm', { pass: begun.pass, code: totpAt(setup.secret, now()) })).status).toBe(400)
    expect((await b.post('/auth/staff/totp/confirm', { pass: setup.pass, code: totpAt(setup.secret, now()) })).body).toEqual({ adminId: 'sana' })
    expect((await b.get('/auth/me')).body).toMatchObject({ role: 'admin', adminId: 'sana' })
    expect((await deps.on('staff').findOne({ _id: 'sana' }))!.totp).not.toContain(setup.secret)
    expect((await strict.guest.post('/auth/staff/totp/confirm', { pass: setup.pass, code: totpAt(setup.secret, now() + 1) })).body.fields.left).toBe('0')

    const next = strict.browser()
    const again = await first(next)
    expect(again.next).toBe('totp')
    // Nobody can go back to setting up another phone, or use one pass for the other.
    expect((await next.post('/auth/staff/totp/start', { pass: again.pass })).status).toBe(409)
    // The step that was used to set it up is spent.
    expect((await next.post('/auth/staff/totp', { pass: again.pass, code: totpAt(setup.secret, now()) })).status).toBe(400)
    strict.at(start + 60_000)
    expect((await next.post('/auth/staff/totp', { pass: again.pass, code: totpAt(setup.secret, now()) })).body).toEqual({ adminId: 'sana' })

    strict.at(start + 180_000)
    const third = await first(strict.guest)
    const guesses = []
    for (let i = 1; i <= 3; i++) guesses.push((await strict.guest.post('/auth/staff/totp', { pass: third.pass, code: totpAt(setup.secret, now() + 50 + i) })).body.fields.left)
    expect(guesses).toEqual(['2', '1', '0'])
    expect((await strict.guest.post('/auth/staff/totp', { pass: third.pass, code: totpAt(setup.secret, now()) })).status).toBe(400)
  })
})

describe('a whole visit, with nothing pretended', () => {
  it('goes from a new address to a report that a neighbour confirms', async () => {
    const city = await openServer()
    try {
      const { deps } = city
      await seedDemo(deps, Date.now())
      const enter = async (email: string, name: string) => {
        const b = city.browser()
        const { body: { demoCode } } = await b.post('/auth/codes', { email })
        const { body: { proof } } = await b.post('/auth/verify', { email, code: demoCode })
        return { b, id: (await b.post('/auth/register', { proof, name })).body.citizen.id as string }
      }
      const [author, neighbour] = [await enter('one@example.com', 'First Person'), await enter('two@example.com', 'Second Person')]
      // The word rules answer, because there is no key. The draft, the reading and the risk are kept by the server itself.
      const { triageId, triage } = await readReportFor(deps, author.id, { media: [], body: 'The manhole cover is missing and a child nearly fell into it.', position: [24.9216, 67.0897], area: 'Gulshan-e-Iqbal', place: 'NIPA Chowrangi', placeAt: [24.9216, 67.0897] })
      const before = (await deps.on('counters').findOne({ _id: 'reports' }))!.next
      const sent = await author.b.post('/reports', { triageId, choices: { title: triage.title, category: triage.category!.value, severity: triage.severity.value, departmentId: triage.department.value }, media: [] }, { 'idempotency-key': triageId })
      expect([sent.status, sent.body.report?.id]).toEqual([201, `KHI-${before + 1}`])
      const id = sent.body.report.id as string
      await expect.poll(async () => (await city.guest.get(`/reports/${id}`)).body.report.status).toBe('under_review')
      expect(await deps.on('reports').findOne({ _id: id })).toMatchObject({ districtId: 'east', risk: { source: 'rules' } })
      expect((await neighbour.b.put(`/reports/${id}/confirm`)).body.confirmCount).toBe(1)
    } finally {
      await city.close()
    }
  })
})

describe('codes from an authenticator', () => {
  it('match the examples of RFC 6238', () => {
    const secret = toBase32(Buffer.from('12345678901234567890'))
    const at = (seconds: number) => totpAt(secret, Math.floor(seconds / 30), 8)
    expect([at(59), at(1111111109), at(1111111111), at(1234567890), at(2000000000), at(20000000000)]).toEqual(['94287082', '07081804', '14050471', '89005924', '69279037', '65353130'])
  })
  it('forgive one step either side, and no more', () => {
    const [secret, now] = [newSecret(), 1_800_000_000_000]
    const step = now / 30_000
    expect([-2, -1, 0, 1, 2].map((d) => stepOf(secret, totpAt(secret, step + d), now))).toEqual([null, step - 1, step, step + 1, null])
  })
})

describe('letters', () => {
  it('go to the mail service as it asks, and a refusal does not repeat the address', async () => {
    const send = vi.fn(async () => new Response('{"message":"bad a@b.example"}', { status: 422 }))
    const mail = createMail({ RESEND_API_KEY: 'key', MAIL_FROM: 'CityPulse <c@x.example>' }, { send })
    await expect(mail.send('a@b.example', 'S', 'T')).rejects.toThrow(/^The mail service answered 422$/)
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer key', 'User-Agent': expect.any(String) })
    expect(JSON.parse(String(init.body))).toEqual({ from: 'CityPulse <c@x.example>', to: ['a@b.example'], subject: 'S', text: 'T' })
  })
  it('stay out of the log of a developer', async () => {
    const say = vi.fn()
    await createMail({}, { say }).send('a@b.example', 'S', 'Your code is 123456')
    expect(say).toHaveBeenCalledOnce()
    expect(say.mock.calls[0]![0]).not.toMatch(/a@b|123456/)
  })
})
