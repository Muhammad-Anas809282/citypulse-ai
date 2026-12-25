import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Citizen, Comment, CommunityEvent, Report } from '@/domain/types'

/**
 * A live build with a server that answers from this file. `server/test` proves that the real one gives
 * these answers. Here the question is what the website sends, keeps and shows.
 */

/* ---------- A server, a browser, a live line ---------- */

const line = vi.hoisted(() => ({ on: {} as Record<string, (x?: unknown) => void>, emitted: [] as unknown[][], opened: 0, url: undefined as unknown, options: {} as Record<string, unknown> }))
vi.mock('socket.io-client', () => ({
  io: (url: unknown, options: Record<string, unknown>) => {
    Object.assign(line, { url, options })
    const socket = {
      active: true, connected: false,
      on: (name: string, listen: (x?: unknown) => void) => { line.on[name] = listen },
      emit: (...sent: unknown[]) => void line.emitted.push(sent),
      connect: () => { line.opened++; socket.connected = true; return socket },
      disconnect: () => { socket.connected = false; return socket },
    }
    return socket
  },
}))

const memory = () => {
  const items = new Map<string, string>()
  return { items, getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k), clear: () => items.clear(), key: () => null, length: 0 }
}
interface Asked { method: string; path: string; body: any; headers: Record<string, string> }
type Answer = { status?: number; body?: unknown }
let asked: Asked[] = []
let answers: Record<string, (asked: Asked) => Answer | Promise<Answer>> = {}
let [local, session] = [memory(), memory()]
const refusal = (status: number, code: string, message: string, fields?: object): Answer => ({ status, body: { code, message, fields } })
const nobody = { role: 'citizen', accountId: null, officialId: null, adminId: null, staffSince: 0 }

const person = (id: string, name: string): Citizen => ({ id, name, bio: '', homeArea: 'Lyari', followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 1 })
const sadia = person('sadia-1', 'Sadia Noor')
const report = (id: string, more: Partial<Report> = {}): Report => ({ id, title: 'Open manhole', body: 'It is wide open.', area: 'Lyari', place: 'Chakiwara', position: [24.87, 66.99], category: 'road', severity: 'high', status: 'under_review', departmentId: 'kmc', authorId: 'bilal-1', createdAt: 10, media: [], confirmCount: 5, followerCount: 2, history: [{ id: 'h1', status: 'submitted', at: 10, by: 'citizen' }], ...more })
const none = { confirmed: [], saved: [], followed: [], helpful: [] }

/** Who the cookie belongs to. A real server reads it, this one is told. */
let here: 'guest' | 'sadia' = 'guest'
beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('VITE_DATA_MODE', 'live')
  vi.stubEnv('VITE_LIVE_URL', 'https://live.example')
  ;[local, session, asked, here] = [memory(), memory(), [], 'guest']
  Object.assign(line, { on: {}, emitted: [], opened: 0 })
  vi.stubGlobal('localStorage', local)
  vi.stubGlobal('window', { localStorage: local, sessionStorage: session })
  const { defaultRules, defaultSettings } = await import('@/domain/platform')
  answers = {
    'GET /auth/me': () => ({ body: here === 'sadia' ? { ...nobody, accountId: sadia.id } : nobody }),
    'GET /reports': () => ({ body: { reports: [report('KHI-1'), report('KHI-2', { authorId: sadia.id, status: 'resolved' })], people: [person('bilal-1', 'Bilal')], comments: [], next: null } }),
    'GET /me/work': () => ({ body: { reports: [], people: [], comments: [], next: null } }),
    'GET /me/community': () => ({ body: here === 'sadia' ? { citizen: sadia, engagement: { ...none, saved: ['KHI-1'] }, notifications: [{ id: 'n1', recipientId: sadia.id, kind: 'reply', title: 'Private words', body: 'B', createdAt: 1, read: false }] } : { citizen: null, engagement: none, notifications: [] } }),
    'GET /me/appeals': () => ({ body: { appeals: [{ id: 'a1', reportId: 'KHI-2', citizenId: sadia.id, body: 'Look again.', at: 1 }] } }),
    'GET /directory': () => ({ body: { areas: ['Lyari'], categories: [], departments: [], officials: [], admins: [] } }),
    'GET /platform/public': () => ({ body: { rules: defaultRules, settings: defaultSettings, zones: null } }),
    'GET /me/commutes': () => (here === 'sadia' ? { body: { commutes: [{ id: 'c1', ownerId: sadia.id, name: 'Secret trip' }] } } : refusal(401, 'sign_in', 'Sign in first.')),
    'GET /me/journeys': () => (here === 'sadia' ? { body: { journeys: [] } } : refusal(401, 'sign_in', 'Sign in first.')),
    'POST /live/ticket': () => ({ body: { ticket: 't1' } }),
  }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const one: Asked = { method: init.method!, path: url.replace('/api/v1', ''), body: init.body ? JSON.parse(String(init.body)) : undefined, headers: init.headers as Record<string, string> }
    asked.push(one)
    const answer = answers[`${one.method} ${one.path.split('?')[0]}`]
    if (!answer) throw new Error(`Nobody answers ${one.method} ${one.path}`)
    const { status = 200, body } = await answer(one)
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  })
})
let stop: (() => void) | undefined
afterEach(() => {
  stop?.()
  stop = undefined
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const open = async () => {
  const [{ startLive, useArrival }, { useCommunity }, { useSession }, { useTravel }, { usePlatform }, { useToasts }, { useDraft }, { auth, staffAuth }, { cityData }, admin] = await Promise.all([
    import('@/store/live'), import('@/store/community'), import('@/store/session'), import('@/store/travel'), import('@/store/platform'), import('@/store/toast'), import('@/store/draft'), import('@/data/auth'), import('@/data/source'), import('@/store/admin'),
  ])
  stop = startLive()
  await vi.waitFor(() => expect([useArrival.getState().status, useCommunity.getState().status, usePlatform.getState().status, useTravel.getState().status]).toEqual(['known', 'ready', 'ready', 'ready']))
  await vi.waitFor(() => expect(line.on.connect).toBeDefined())
  const hear = (event: CommunityEvent) => line.on.event!(event)
  const told = () => useToasts.getState().items.map((t) => [t.title, t.body])
  const shown = (id: string) => useCommunity.getState().reports.find((r) => r.id === id)
  return { community: useCommunity, session: useSession, travel: useTravel, platform: usePlatform, draft: useDraft, auth, staffAuth, cityData, admin, hear, told, shown }
}
const calls = (method: string, path: string) => asked.filter((a) => a.method === method && a.path === path)

/* ---------- Coming and going ---------- */

describe('who is here', () => {
  it('comes from the server at the start, and nothing personal is left in the browser', async () => {
    here = 'sadia'
    local.setItem('citypulse.session', JSON.stringify({ state: { role: 'admin', adminId: 'demo-admin', accountId: 'someone', staffSince: Date.now() }, version: 0 }))
    const { session: s, community, travel, platform } = await open()
    expect(s.getState()).toMatchObject({ role: 'citizen', accountId: sadia.id, adminId: null, officialId: null })
    expect(community.getState().notifications).toHaveLength(1)
    expect(travel.getState().commutes).toHaveLength(1)
    expect(platform.getState().appeals).toHaveLength(1)
    community.getState().toggle('save', 'KHI-1')
    platform.setState({ flags: [] })
    const kept = JSON.stringify([...local.items])
    expect(kept).not.toMatch(/sadia|Sadia|Private words|Secret trip|KHI-|Bilal|demo-admin|someone/)
    expect([...local.items.keys()].filter((k) => !['citypulse.session', 'citypulse.draft', 'citypulse.ui', 'citypulse.theme'].includes(k))).toEqual([])
    expect(JSON.stringify([...session.items])).not.toMatch(/Private words|Secret trip|Sadia Noor/)
  })
  it('decides what is asked for: a guest is never refused anything', async () => {
    await open()
    expect(asked.map((a) => a.path)).toEqual(expect.arrayContaining(['/auth/me', '/platform/public', '/me/community']))
    expect(asked.filter((a) => /admin|desk|commutes|journeys|appeals/.test(a.path))).toEqual([])
  })
  it('signing in loads everything again as that person, on a line of their own', async () => {
    const { auth, session: s, community, travel } = await open()
    expect(community.getState().notifications).toEqual([])
    answers['POST /auth/codes'] = () => ({ body: {} })
    answers['POST /auth/verify'] = ({ body }) => {
      if (body.code !== '123456') return refusal(400, 'wrong_code', 'That code does not match.', { left: '2' })
      here = 'sadia'
      return { body: { accountId: sadia.id } }
    }
    expect(await auth.requestCode(' s@example.com ')).toEqual({ demoCode: '' })
    expect(await auth.verifyCode('s@example.com', '000000')).toEqual({ ok: false })
    expect(await auth.verifyCode('s@example.com', '123456')).toEqual({ ok: true, accountId: sadia.id })
    const lines = line.opened
    s.getState().signIn(sadia.id)
    await vi.waitFor(() => expect(community.getState().citizens.some((c) => c.id === sadia.id)).toBe(true))
    await vi.waitFor(() => expect([travel.getState().commutes.length, line.opened]).toEqual([1, lines + 1]))
    expect(community.getState().engagement[sadia.id]!.saved).toEqual(['KHI-1'])
  })
  it('joining sends the proof once, and the name', async () => {
    const { auth, community } = await open()
    answers['POST /auth/verify'] = () => ({ body: { accountId: null, proof: 'sealed' } })
    answers['POST /auth/register'] = ({ body }) => ({ status: 201, body: { citizen: { ...sadia, name: body.name }, notifications: [] } })
    expect(await auth.verifyCode('s@example.com', '123456')).toEqual({ ok: true, accountId: null })
    expect((await community.getState().createCitizen(' Sadia ')).name).toBe('Sadia')
    expect(calls('POST', '/auth/register')[0]!.body).toEqual({ proof: 'sealed', name: 'Sadia' })
  })
  it('signing out clears the screen at once, and asks again only when the server has let go', async () => {
    here = 'sadia'
    const { session: s, community, travel, told } = await open()
    let letGo = () => undefined as void
    answers['POST /auth/sign-out'] = () => new Promise((done) => { letGo = () => { here = 'guest'; done({ status: 204 }) } })
    const before = calls('GET', '/me/community').length
    s.getState().signOut()
    expect([community.getState().notifications, community.getState().engagement, travel.getState().commutes]).toEqual([[], {}, []])
    await new Promise((r) => setTimeout(r, 20))
    expect(calls('GET', '/me/community')).toHaveLength(before)
    letGo()
    await vi.waitFor(() => expect(community.getState().status).toBe('ready'))
    expect(community.getState().notifications).toEqual([])
    expect(told()).toEqual([])
  })
  it('a session that the server ended is noticed, and said', async () => {
    here = 'sadia'
    const { session: s, community, hear, told } = await open()
    here = 'guest'
    hear({ type: 'access-ended' })
    await vi.waitFor(() => expect(s.getState().accountId).toBeNull())
    await vi.waitFor(() => expect(community.getState().status).toBe('ready'))
    expect(community.getState().notifications).toEqual([])
    expect(told()[0]![0]).toBe('You are signed out')
  })
  it('an administrator shows their phone before the desk opens', async () => {
    const { staffAuth } = await open()
    answers['POST /auth/staff/codes'] = () => ({ body: { sentTo: 's•••••@x.example' } })
    answers['POST /auth/staff/verify'] = () => ({ body: { next: 'enrol', pass: 'p1' } })
    answers['POST /auth/staff/totp/start'] = ({ body }) => ({ body: { secret: 'ABCD', link: 'otpauth://x', pass: `${body.pass}+key` } })
    answers['POST /auth/staff/totp/confirm'] = ({ body }) => (body.pass === 'p1+key' ? { body: { adminId: 'sana' } } : refusal(400, 'wrong_code', 'No', { left: '1' }))
    expect(await staffAuth.requestCode('CP-0001')).toEqual({ ok: true, demoCode: '', sentTo: 's•••••@x.example' })
    expect(await staffAuth.verifyCode('CP-0001', '123456')).toEqual({ ok: true, next: 'enrol' })
    expect(await staffAuth.startPhone!()).toEqual({ secret: 'ABCD', link: 'otpauth://x' })
    expect(await staffAuth.verifyPhone!('123456', true)).toEqual({ ok: true, adminId: 'sana' })
    answers['POST /auth/staff/codes'] = () => refusal(403, 'revoked', 'Gone')
    expect(await staffAuth.requestCode('CP-0001')).toEqual({ ok: false, revoked: true })
  })
})

/* ---------- Doing things ---------- */

describe('a change', () => {
  it('to a total is counted once, whoever tells it', async () => {
    here = 'sadia'
    const { community, shown, hear } = await open()
    answers['PUT /reports/KHI-1/confirm'] = () => ({ body: { confirmCount: 8, followerCount: 2 } })
    community.getState().toggle('confirm', 'KHI-1')
    expect(shown('KHI-1')!.confirmCount).toBe(6)
    // Two neighbours were faster, and the server's total holds all three.
    await vi.waitFor(() => expect(shown('KHI-1')!.confirmCount).toBe(8))
    hear({ type: 'counts', reportId: 'KHI-1', confirmCount: 8, followerCount: 2 })
    expect([shown('KHI-1')!.confirmCount, community.getState().engagement[sadia.id]!.confirmed]).toEqual([8, ['KHI-1']])
  })
  it('that is refused goes back, keeps newer totals, and says why in the server’s words', async () => {
    here = 'sadia'
    const { community, shown, hear, told } = await open()
    answers['PUT /reports/KHI-1/confirm'] = async () => {
      hear({ type: 'counts', reportId: 'KHI-1', confirmCount: 9, followerCount: 2 })
      return refusal(409, 'conflict', 'This report is closed, so its confirmations stand.')
    }
    community.getState().toggle('confirm', 'KHI-1')
    await vi.waitFor(() => expect(told()).toEqual([['That did not save', 'This report is closed, so its confirmations stand.']]))
    expect([shown('KHI-1')!.confirmCount, community.getState().engagement[sadia.id]!.confirmed]).toEqual([9, []])
  })
  it('a comment that comes back over the line is the same comment', async () => {
    here = 'sadia'
    const { community, hear } = await open()
    answers['POST /reports/KHI-1/comments'] = () => ({ status: 201, body: {} })
    community.getState().addComment('KHI-1', ' Same here. ')
    const [mine] = community.getState().comments
    const [sent] = calls('POST', '/reports/KHI-1/comments')
    expect(sent).toMatchObject({ body: { id: mine!.id, body: 'Same here.' }, headers: { 'Idempotency-Key': mine!.id } })
    expect(sent!.body).not.toHaveProperty('authorId')
    hear({ type: 'comment', comment: { ...mine!, authorId: 'hidden-1', createdAt: 5 } })
    expect(community.getState().comments).toEqual([expect.objectContaining({ id: mine!.id, authorId: sadia.id })])
  })
  it('a newcomer’s comment brings the newcomer, and a deleted one loses its words', async () => {
    const { community, hear } = await open()
    const comment: Comment = { id: 'x1', reportId: 'KHI-1', authorId: 'new-1', body: 'Hello', createdAt: 5, helpfulCount: 0 }
    hear({ type: 'comment', comment, people: [person('new-1', 'Newcomer')] } as CommunityEvent)
    expect(community.getState().citizens.find((c) => c.id === 'new-1')?.name).toBe('Newcomer')
    hear({ type: 'comment', comment: { ...comment, body: '', deleted: true } })
    expect(community.getState().comments).toMatchObject([{ id: 'x1', body: '', deleted: true }])
  })
  it('an answer about a repair is one step, not two', async () => {
    here = 'sadia'
    const { community, shown, hear } = await open()
    answers['POST /reports/KHI-2/answer'] = () => ({ body: {} })
    community.getState().answerResolution('KHI-2', false, 'Still leaking.')
    const [sent] = calls('POST', '/reports/KHI-2/answer')
    expect(sent!.body).toEqual({ id: expect.any(String), fixed: false, note: 'Still leaking.' })
    hear({ type: 'status', reportId: 'KHI-2', event: { id: sent!.body.id, status: 'assigned', at: 99, by: 'citizen', note: 'Still leaking.' } })
    expect(shown('KHI-2')).toMatchObject({ status: 'assigned', history: [{}, { by: 'citizen' }] })
  })
  it('that meets an ended session shows the sign-in state again', async () => {
    here = 'sadia'
    const { community, session: s } = await open()
    answers['PATCH /me'] = () => { here = 'guest'; return refusal(401, 'sign_in', 'Sign in first.') }
    community.getState().updateCitizen(sadia.id, { bio: 'x' })
    await vi.waitFor(() => expect(s.getState().accountId).toBeNull())
  })
})

describe('an administrator', () => {
  it('can pause somebody this browser was never given', async () => {
    const [{ useDirectory }, { useSession }, { pauseCitizen }] = await Promise.all([import('@/store/directory'), import('@/store/session'), import('@/store/admin')])
    useDirectory.setState({ admins: [{ id: 'sana', staffNo: 'CP-0001', name: 'Sana', title: 'Administrator' }] as never })
    useSession.setState({ role: 'admin', adminId: 'sana', staffSince: Date.now() })
    answers['POST /admin/citizens/far-away/suspension'] = () => ({ body: { done: true } })
    expect(pauseCitizen(person('far-away', 'Not Loaded'), 7, 'The same advert, five times.')).toBe(true)
    await vi.waitFor(() => expect(asked.find((a) => a.path === '/admin/citizens/far-away/suspension')?.body).toEqual({ days: 7, reason: 'The same advert, five times.' }))
  })
})

describe('sending a report', () => {
  const kept = { language: 'English', title: 'T', category: null, severity: { value: 'high' }, department: { value: 'kmc' }, moderation: { verdict: 'clear', checks: [] }, duplicates: [], emergency: false, evidence: [], detections: {}, triageId: 'reading-1' }
  const { id: _, ...written } = report('x', { authorId: sadia.id, title: 'Mine', media: [{ id: 'm1', source: 'upload', kind: 'image', fileKey: 'f1', alt: 'Photo' }] })
  it('sends the reading, the choices and the photos, with a key that stays the same', async () => {
    here = 'sadia'
    const { community, draft } = await open()
    draft.setState({ triage: kept as never })
    answers['POST /reports'] = () => refusal(503, 'not_ready', 'Later')
    await expect(community.getState().submitReport(written)).rejects.toThrow('Later')
    answers['POST /reports'] = () => ({ status: 201, body: { report: { ...written, id: 'KHI-9' } } })
    await community.getState().submitReport({ ...written, createdAt: 77 })
    const [first, second] = calls('POST', '/reports')
    expect(first!.body).toEqual({ triageId: 'reading-1', choices: { title: 'Mine', category: 'road', severity: 'high', departmentId: 'kmc' }, media: [{ id: 'm1', source: 'upload', kind: 'image', fileKey: 'f1', alt: 'Photo' }] })
    expect([first!.headers['Idempotency-Key'], second!.headers['Idempotency-Key']]).toEqual(['reading-1', 'reading-1'])
  })
  it('shows it once, also when the live line was faster', async () => {
    here = 'sadia'
    const { community, draft, hear } = await open()
    draft.setState({ triage: kept as never })
    answers['POST /reports'] = () => {
      hear({ type: 'report', report: { ...written, id: 'KHI-9' }, people: [sadia] })
      return { status: 201, body: { report: { ...written, id: 'KHI-9' } } }
    }
    await community.getState().submitReport(written)
    expect(community.getState().reports.filter((r) => r.id === 'KHI-9')).toHaveLength(1)
    expect(community.getState().engagement[sadia.id]!.followed).toEqual(['KHI-9'])
  })
  it('goes back to the check when the server no longer has the reading, and keeps the words', async () => {
    here = 'sadia'
    const { community, draft } = await open()
    draft.setState({ triage: kept as never, checkedKey: 'k', body: 'What I wrote' })
    answers['POST /reports'] = () => refusal(409, 'check_again', 'Check it once more.')
    await expect(community.getState().submitReport(written)).rejects.toThrow('Check it once more.')
    expect(draft.getState()).toMatchObject({ checkedKey: null, body: 'What I wrote' })
  })
})

/* ---------- News ---------- */

describe('the live line', () => {
  it('asks for a new ticket at every attempt, and tries WebSocket first', async () => {
    await open()
    expect([line.url, line.options.path, line.options.transports]).toEqual(['https://live.example', '/live', ['websocket', 'polling']])
    const give = vi.fn()
    const auth = line.options.auth as (give: (x: object) => void) => void
    auth(give); auth(give)
    await vi.waitFor(() => expect(give.mock.calls).toEqual([[{ ticket: 't1' }], [{ ticket: 't1' }]]))
    expect(calls('POST', '/live/ticket')).toHaveLength(2)
  })
  it('follows the report that is open, also after it was cut', async () => {
    const { cityData } = await open()
    const { watch } = cityData as { watch?: (id: string | null) => void }
    watch!('KHI-1')
    line.on.connect!()
    await vi.waitFor(() => expect(line.emitted).toContainEqual(['watch', 'KHI-1']))
    line.emitted.length = 0
    line.on.connect!()
    expect(line.emitted).toEqual([['watch', 'KHI-1']])
    watch!(null)
    await vi.waitFor(() => expect(line.emitted.at(-1)).toEqual(['leave', 'KHI-1']))
  })
  it('loads what was missed after a cut, without emptying the screen', async () => {
    const { community } = await open()
    line.on.connect!()
    const before = calls('GET', '/me/community').length
    const seen: string[] = []
    const off = community.subscribe((s) => void seen.push(s.status))
    answers['GET /reports'] = () => ({ body: { reports: [report('KHI-1'), report('KHI-3')], people: [], comments: [], next: null } })
    line.on.connect!()
    await vi.waitFor(() => expect(community.getState().reports.map((r) => r.id)).toContain('KHI-3'))
    off()
    expect(calls('GET', '/me/community')).toHaveLength(before + 1)
    expect(new Set(seen)).toEqual(new Set(['ready']))
  })
  it('loads the rules again when they changed', async () => {
    const { platform, hear } = await open()
    const { defaultRules, defaultSettings } = await import('@/domain/platform')
    answers['GET /platform/public'] = () => ({ body: { rules: defaultRules, settings: { ...defaultSettings, newReports: false }, zones: null } })
    hear({ type: 'changed', what: 'platform' })
    await vi.waitFor(() => expect(platform.getState().settings.newReports).toBe(false))
  })
})

describe('the past and the present', () => {
  it('are one list with every job once, and the one on screen wins', async () => {
    const { joined } = await import('@/domain/performance')
    expect(joined([{ id: 'a', n: 1 }, { id: 'b', n: 1 }], [{ id: 'b', n: 2 }, { id: 'c', n: 2 }])).toEqual([{ id: 'a', n: 1 }, { id: 'b', n: 2 }, { id: 'c', n: 2 }])
  })
})
