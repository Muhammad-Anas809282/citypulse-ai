import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { districtAt, type District } from '@/domain/city'
import { defaultRules, defaultSettings } from '@/domain/platform'
import type { CitizenDoc, ReportDoc, StaffDoc } from '../src/core/docs'
import { toArea, toPoint } from '../src/core/geo'
import { readingRoutes } from '../src/modules/reading'
import { openServer, type Browser } from './harness'

let s: Awaited<ReturnType<typeof openServer>>
const NOW = Date.UTC(2026, 11, 20, 9)
const HOUR = 3_600_000

const citizen = (id: string, name: string, more: Partial<CitizenDoc> = {}): CitizenDoc => ({ _id: id, name, bio: '', homeArea: 'Saddar', followedAreas: [], interests: [], hideName: false, alerts: { replies: false, statusChanges: false, areaAlerts: false }, onboarded: true, joinedAt: 5, ...more })
const loud = { replies: true, statusChanges: true, areaAlerts: true }
const staff = (id: string, role: 'official' | 'admin', more: Partial<StaffDoc> = {}): StaffDoc => ({ _id: id, staffNo: `NO-${id}`, name: `Staff ${id}`, title: 'Desk', role, departmentId: null, zoneId: null, workEmail: `WORKMAIL-${id}@example.test`, powers: [], revokedAt: null, ...more })

const lyari: [number, number] = [24.87, 67.0]
const gulshan: [number, number] = [24.92, 67.09]
function report(id: string, authorId: string, more: Partial<ReportDoc> = {}): ReportDoc {
  const position = more.position ?? gulshan
  return {
    _id: id, title: `Report ${id}`, body: 'Something is wrong here.', area: 'Gulshan-e-Iqbal', place: 'Block 5', position, category: 'road', severity: 'moderate', status: 'submitted',
    departmentId: 'kwsc', authorId, createdAt: NOW - HOUR, media: [], confirmCount: 0, followerCount: 0, history: [{ id: `${id}-1`, status: 'submitted', at: NOW - HOUR, by: 'citizen' }],
    location: toPoint(position), districtId: 'east', visibility: 'public', version: 7, risk: { danger: 0.9, at: NOW, source: 'rules' } as never, ...more,
  }
}
const comment = (id: string, reportId: string, authorId: string, body: string, more = {}) => ({ _id: id, reportId, authorId, body, createdAt: NOW - 1000, helpfulCount: 0, ...more })
const square = (lat: number, lng: number): [number, number][] => [[lat - 0.02, lng - 0.02], [lat - 0.02, lng + 0.02], [lat + 0.02, lng + 0.02], [lat + 0.02, lng - 0.02]]

beforeAll(async () => {
  s = await openServer()
  s.at(NOW)
  const { on } = s.deps
  await on('areas').insertMany(['Clifton', 'Gulshan-e-Iqbal', 'Lyari', 'Saddar'].map((_id) => ({ _id })))
  await on('departments').insertMany([{ _id: 'kwsc', name: 'Water Board', shortName: 'KWSC', remit: 'Water' }, { _id: 'kmc', name: 'Municipal', shortName: 'KMC', remit: 'Roads' }])
  await on('categories').insertMany([{ _id: 'road', label: 'Road damage', example: 'A broken road', departmentId: 'kmc' }, { _id: 'flooding', label: 'Flooding', example: 'Standing water', departmentId: 'kwsc' }])
  await on('staff').insertMany([
    staff('omar', 'official', { departmentId: 'kmc', zoneId: 'kmc-east' }),
    staff('gone', 'official', { departmentId: 'kmc', zoneId: 'kmc-east', revokedAt: 1 }),
    staff('mod', 'admin', { powers: ['moderation.review', 'people.manage'], totp: 'TOTPSECRET' }),
    staff('plat', 'admin', { powers: ['platform.configure'] }),
  ])
  await on('citizens').insertMany([
    citizen('ayesha', 'Ayesha Siddiqui', { bio: 'Teacher', homeArea: 'Gulshan-e-Iqbal', followedAreas: ['AYESHAFOLLOWS'], interests: ['road'], alerts: loud }),
    citizen('hinaRealId', 'Hina Secretname', { bio: 'HINABIO', homeArea: 'Lyari', followedAreas: ['HINAFOLLOWS'], hideName: true, alerts: loud }),
    citizen('bilal', 'Bilal Ahmed'),
    citizen('kamran', 'Kamran Lyariwala', { homeArea: 'Lyari', suspension: { until: null, reason: 'SUSPENDREASON', at: 1 } }),
  ])
  await on('identities').insertMany([
    { _id: 'i1', citizenId: 'ayesha', kind: 'email', valueHash: 'h1', value: 'CONTACT-ayesha@example.test', at: 1 },
    { _id: 'i2', citizenId: 'hinaRealId', kind: 'phone', valueHash: 'h2', value: 'CONTACT-03001234567', at: 1 },
  ])
  await on('reports').insertMany([
    report('KHI-1', 'ayesha', { title: 'Open manhole on University Road', body: 'The manhole cover is missing.', confirmCount: 3, category: 'road', createdAt: NOW - 5 * HOUR }),
    report('KHI-2', 'hinaRealId', { title: 'Gutter ka dhakkan ghayab hai', body: 'سڑک پر گٹر کا ڈھکن نہیں ہے', area: 'Lyari', place: 'Chakiwara', position: lyari, districtId: 'south', category: 'flooding', confirmCount: 9, createdAt: NOW - 4 * HOUR }),
    report('KHI-3', 'hinaRealId', { title: 'HELDSENTINEL manhole', area: 'Lyari', position: lyari, visibility: 'held', createdAt: NOW - 3 * HOUR }),
    report('KHI-4', 'ayesha', { title: 'REFUSEDSENTINEL manhole', status: 'rejected', visibility: 'refused', createdAt: NOW - 2 * HOUR }),
    report('KHI-5', 'kamran', { title: 'Streetlight out', status: 'resolved', category: 'road', createdAt: NOW - 6 * HOUR }),
  ])
  await on('comments').insertMany([
    comment('c1', 'KHI-1', 'hinaRealId', 'I saw it too.'),
    comment('c2', 'KHI-1', 'ayesha', 'Thank you.', { parentId: 'c1' }),
    comment('c3', 'KHI-1', 'ayesha', 'DELETEDBODY', { deleted: true }),
    comment('c4', 'KHI-2', 'bilal', 'REMOVEDBODY', { removed: true }),
    comment('c5', 'KHI-2', 'kwsc', 'A crew is coming.', { official: true }),
    comment('c6', 'KHI-3', 'hinaRealId', 'HELDCOMMENT'),
    comment('c7', 'KHI-2', 'ayesha', 'Still open this morning.'),
    comment('c8', 'KHI-4', 'ayesha', 'REFUSEDSENTINEL note'),
  ])
  const engaged = (citizenId: string, action: 'confirm' | 'save' | 'follow', targetId: string) => ({ _id: `${citizenId}-${action}-${targetId}`, citizenId, action, targetId, at: NOW })
  await on('engagements').insertMany([engaged('ayesha', 'confirm', 'KHI-2'), engaged('ayesha', 'confirm', 'KHI-3'), engaged('ayesha', 'save', 'KHI-5'), engaged('hinaRealId', 'confirm', 'KHI-1'), engaged('hinaRealId', 'follow', 'KHI-1')])
  await on('districts').insertMany([
    { _id: 'east', name: 'East', label: gulshan, ring: square(...gulshan), border: toArea(square(...gulshan)) },
    { _id: 'south', name: 'South', label: lyari, ring: square(...lyari), border: toArea(square(...lyari)) },
  ])
  await on('zones').insertOne({ _id: 'kmc-east', departmentId: 'kmc', name: 'East office', districts: ['east'] })
  const reading = { area: 'Lyari', at: lyari, note: 'Rising', updatedAt: NOW, path: [lyari, gulshan] }
  await on('signals').insertMany([
    { _id: 'drain-1', kind: 'drain', title: 'Drain', blocked: 70, reportIds: ['KHI-2'], source: 'SOURCESENTINEL', ...reading } as never,
    { _id: 'drain-2', kind: 'drain', title: 'Drain of a held report', blocked: 70, reportIds: ['KHI-3'], source: 'sensor', ...reading } as never,
  ])
  await on('roadNotices').insertMany([
    { _id: 'notice-1', kind: 'road', title: 'Works', hazard: 'works', until: 'Friday', reportIds: ['KHI-1'], departmentId: 'kmc', takenDownAt: null, ...reading },
    { _id: 'notice-2', kind: 'road', title: 'Old works', hazard: 'works', until: 'Monday', reportIds: [], departmentId: 'kmc', takenDownAt: NOW, ...reading },
  ])
  const scores = { south: 60, central: 60, east: 70, west: 60, korangi: 60, malir: 60, keamari: 60 }
  await on('pulseDays').insertMany([3, 2, 1].map((n) => ({ _id: `d${n}`, at: NOW - n * 24 * HOUR, scores })))
  await on('platform').insertOne({ _id: 'platform', version: 3, rules: defaultRules, settings: { ...defaultSettings, staffHours: 8 }, changedBy: 'CHANGEDBY', at: NOW })
})
afterAll(() => s?.close())

const everyUrl = [
  '/directory', '/reports', '/reports?sort=most-confirmed', '/reports?author=me', '/reports?area=Lyari&state=open&category=flooding&department=kwsc',
  ...['KHI-1', 'KHI-2', 'KHI-3', 'KHI-4', 'KHI-5', 'nothing'].flatMap((id) => [`/reports/${id}`, `/reports/${id}/comments`]),
  ...['ayesha', 'hinaRealId', 'bilal', 'kamran', 'nobody'].map((id) => `/citizens/${id}`),
  ...['manhole', 'gutter', 'گٹر', 'hina', 'lyari', 'saddar', 'a', 'heldsentinel', 'refusedsentinel', 'deletedbody', 'CONTACT'].map((q) => `/search?q=${encodeURIComponent(q)}`),
  '/me/work', '/city', '/city/pulse?days=30', '/platform/public', '/public/today', '/map/reports?bbox=66.9,24.8,67.2,25',
]

const viewers = async (): Promise<[string, Browser][]> => [
  ['guest', s.guest], ['stranger', await s.citizen('bilal')], ['author', await s.citizen('ayesha')],
  ['official', await s.staff('omar')], ['moderator', await s.staff('mod')], ['other admin', await s.staff('plat')],
]

/** What this viewer must never be sent, whatever they ask. */
function forbidden(who: string): string[] {
  const moderator = who === 'moderator'
  return [
    'Hina Secretname', 'HINABIO', 'HINAFOLLOWS', 'CONTACT-', 'WORKMAIL', 'TOTPSECRET', '"workEmail"', '"powers"', '"totp"', '"visibility"', '"version"', '"risk"', '"saved"', '"followed"', 'CHANGEDBY', 'SOURCESENTINEL',
    // An administrator who manages people is given the id, to ask for the name through the door that writes it down (core/views.ts).
    ...(moderator ? [] : ['hinaRealId', 'HELDSENTINEL', 'HELDCOMMENT', '"KHI-3"', 'REMOVEDBODY', 'SUSPENDREASON']),
    ...(who === 'author' ? [] : ['AYESHAFOLLOWS', '"replies":true', 'DELETEDBODY']),
    ...(who === 'author' || moderator ? [] : ['REFUSEDSENTINEL', '"KHI-4"']),
  ]
}

describe('what waits at a desk', () => {
  it('is every open report of that desk however old, what waits for a moderator, and nothing for a visitor', async () => {
    const ids = async (browser: Browser) => (await browser.get<{ reports: { id: string }[] }>('/me/work')).body.reports.map((r) => r.id)
    expect([await ids(s.guest), await ids(await s.citizen('ayesha'))]).toEqual([[], []])
    expect(await ids(await s.staff('omar'))).toEqual([])
    await s.deps.on('reports').insertMany([report('KHI-90', 'bilal', { departmentId: 'kmc', createdAt: NOW - 400 * 24 * HOUR }), report('KHI-91', 'bilal', { departmentId: 'kmc', status: 'confirmed' })])
    expect(await ids(await s.staff('omar'))).toEqual(['KHI-90'])
    const waiting = await ids(await s.staff('mod'))
    expect(waiting).toContain('KHI-3')
    expect(waiting).not.toContain('KHI-91')
    await s.deps.on('reports').deleteMany({ _id: { $in: ['KHI-90', 'KHI-91'] } })
  })
})

describe('what anyone is sent', () => {
  it('is checked on every route there is', () => {
    const routes = readingRoutes(s.deps).stack.map((layer) => (layer as { route: { path: string } }).route.path)
    const missed = routes.filter((route) => !everyUrl.some((url) => new RegExp(`^${route.replace(/:id/g, '[^/]+')}$`).test(url.split('?')[0]!)))
    expect(routes.length).toBe(12)
    expect(missed).toEqual([])
  })

  it('never holds a hidden name, a report they may not see, a contact or another person’s settings', async () => {
    const leaks: string[] = []
    for (const [who, browser] of await viewers()) {
      for (const url of everyUrl) {
        const { status, body } = await browser.get(url)
        if (status >= 500) leaks.push(`${who} ${url} failed with ${status}`)
        const raw = JSON.stringify(body)
        for (const secret of forbidden(who)) if (raw.includes(secret)) leaks.push(`${who} ${url}: ${secret}`)
      }
    }
    expect(leaks).toEqual([])
  })

  it('does hold what they may see, so the check above means something', async () => {
    const [guest, , author, , moderator] = (await viewers()).map(([, b]) => b)
    const feed = (await guest!.get('/reports')).body
    expect(feed.reports.map((r: ReportDoc) => r._id ?? (r as never as { id: string }).id)).toEqual(['KHI-2', 'KHI-1', 'KHI-5'])
    const hidden = feed.people.find((p: { id: string }) => p.id === feed.reports[0].authorId)
    expect(hidden).toMatchObject({ hideName: true, name: '', homeArea: 'Lyari' })
    expect(JSON.stringify((await author!.get('/reports?author=me')).body)).toContain('REFUSEDSENTINEL')
    expect(JSON.stringify((await moderator!.get('/reports')).body)).toContain('HELDSENTINEL')
    const own = (await (await s.citizen('hinaRealId')).get('/citizens/hinaRealId')).body
    expect(own.citizen).toMatchObject({ name: 'Hina Secretname', followedAreas: ['HINAFOLLOWS'] })
    expect(own.reports.map((r: { id: string }) => r.id)).toEqual(['KHI-3', 'KHI-2'])
  })

  it('gives each comment the name its writer has on that report, and blanks what was taken back', async () => {
    const { body } = await s.guest.get('/reports/KHI-1/comments')
    const [first, reply, taken] = body.comments
    expect(first.authorId).toMatch(/^hidden-/)
    expect(body.people.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining([first.authorId, 'ayesha']))
    expect([reply.body, taken.body, taken.deleted]).toEqual(['Thank you.', '', true])
  })

  it('keeps a profile to what is public, and answers a hidden and an unknown person the same', async () => {
    const { body } = await s.guest.get('/citizens/ayesha')
    expect(body.citizen).toMatchObject({ id: 'ayesha', name: 'Ayesha Siddiqui', followedAreas: [] })
    expect([body.reports, body.confirmed, body.commented].map((list) => list.map((r: { id: string }) => r.id))).toEqual([['KHI-1'], ['KHI-2'], ['KHI-2', 'KHI-1']])
    expect(body.comments.map((c: { id: string }) => c.id).sort()).toEqual(['c2', 'c7'])
    // What she only saved is hers alone.
    expect(JSON.stringify(body)).not.toContain('KHI-5')
    const [hidden, unknown] = [await s.guest.get('/citizens/hinaRealId'), await s.guest.get('/citizens/nobody')]
    expect([hidden.status, unknown.status]).toEqual([404, 404])
    expect(hidden.body).toEqual(unknown.body)
    // A report that may not be seen answers like one that never existed.
    expect((await s.guest.get('/reports/KHI-3')).body).toEqual((await s.guest.get('/reports/KHI-999')).body)
  })

  it('names staff only to staff, and only those still let in', async () => {
    expect((await s.guest.get('/directory')).body).toMatchObject({ officials: [], admins: [], areas: ['Clifton', 'Gulshan-e-Iqbal', 'Lyari', 'Saddar'] })
    const { body } = await (await s.staff('omar')).get('/directory')
    expect(body.officials).toEqual([{ id: 'omar', staffNo: 'NO-omar', name: 'Staff omar', title: 'Desk', departmentId: 'kmc', zoneId: 'kmc-east' }])
    expect(body.admins.map((a: object) => Object.keys(a))).toEqual([['id', 'staffNo', 'name', 'title'], ['id', 'staffNo', 'name', 'title']])
  })

  it('answers “mine” only to a citizen', async () => {
    expect((await s.guest.get('/reports?author=me')).status).toBe(401)
    expect((await (await s.staff('omar')).get('/reports?author=me')).status).toBe(403)
    expect((await s.guest.get('/reports?author=ayesha')).status).toBe(400)
  })
})

describe('search', () => {
  const found = async (q: string, browser = s.guest) => (await browser.get(`/search?q=${encodeURIComponent(q)}`)).body
  const ids = async (q: string) => (await found(q)).reports.map((r: { id: string }) => r.id)

  it('finds whole and partial words in English, Roman Urdu and Urdu', async () => {
    for (const q of ['manhole', 'manh', 'University Road']) expect(await ids(q)).toEqual(['KHI-1'])
    for (const q of ['gutter ka dhakkan', 'dhak', 'گٹر', 'ڈھک', 'گٹر کا ڈھکن', 'flood', 'chakiwara', 'KHI-2']) expect(await ids(q)).toEqual(['KHI-2'])
    // Every word has to be there, and a word is found from its start only.
    expect(await ids('manhole lyari')).toEqual([])
    expect(await ids('hole')).toEqual([])
  })

  it('finds people who do not hide their name, and areas', async () => {
    expect((await found('lyar')).people.map((p: { name: string }) => p.name)).toEqual(['Kamran Lyariwala'])
    expect((await found('lyar')).areas).toEqual(['Lyari'])
    expect((await found('gulshan-e')).areas).toEqual(['Gulshan-e-Iqbal'])
    expect((await found('hina')).people).toEqual([])
    expect((await found('secretname', await s.citizen('hinaRealId'))).people).toEqual([])
  })

  it('takes a pattern for plain text, and refuses what is too long', async () => {
    for (const q of ['.*', '.', '(', '[a-z]+', '^', '$where', '\u0000', '"', '-']) {
      const { status, body } = await s.guest.get(`/search?q=${encodeURIComponent(q)}`)
      expect([q, status, body.reports.length]).toEqual([q, 200, 0])
    }
    // The signs are dropped, so only the word is looked for.
    expect(await ids('man.*')).toEqual(['KHI-1'])
    expect((await s.guest.get(`/search?q=${'a'.repeat(81)}`)).status).toBe(400)
    expect((await s.guest.get('/search?q=a&q=b')).status).toBe(400)
    expect((await s.guest.get('/reports?area=.*')).body.reports).toEqual([])
  })
})

describe('the city', () => {
  it('sends borders that put each report in its own district', async () => {
    const { body } = await s.guest.get('/city')
    const districts = body.districts as District[]
    for (const r of (await s.guest.get('/reports')).body.reports) {
      const stored = (await s.deps.on('reports').findOne({ _id: r.id }))!
      expect(districtAt(r.position, districts)?.id).toBe(stored.districtId)
      expect((await s.deps.on('districts').findOne({ border: { $geoIntersects: { $geometry: stored.location } } }))?._id).toBe(stored.districtId)
    }
    expect(body.zones).toEqual([{ id: 'kmc-east', departmentId: 'kmc', name: 'East office', districts: ['east'] }])
    expect(body.pulseHistory.map((d: { at: number }) => d.at)).toEqual([3, 2, 1].map((n) => NOW - n * 24 * HOUR))
    expect((await s.guest.get('/city/pulse?days=2')).body.pulseHistory).toHaveLength(2)
    expect((await s.guest.get('/city/pulse?days=0')).status).toBe(400)
  })

  it('joins the readings with the road notices that are still up', async () => {
    const signals = (await s.guest.get('/city')).body.signals as { id: string; kind: string; reportIds: string[] }[]
    expect(signals.map((x) => x.id).sort()).toEqual(['drain-1', 'notice-1'])
    expect(Object.keys(signals.find((x) => x.id === 'notice-1')!).sort()).toEqual(['area', 'at', 'hazard', 'id', 'kind', 'note', 'path', 'reportIds', 'title', 'until', 'updatedAt'])
    const seen = (await (await s.staff('mod')).get('/city')).body.signals
    expect(seen.map((x: { id: string }) => x.id)).toContain('drain-2')
  })

  it('sends the rules and settings in force, without who changed them', async () => {
    const { body } = await s.guest.get('/platform/public')
    expect(body.settings).toMatchObject({ staffHours: 8, newReports: true })
    expect(Object.keys(body).sort()).toEqual(['rules', 'settings', 'zones'])
  })

  it('shows on the map what is inside the box', async () => {
    const at = async (bbox: string) => (await s.guest.get(`/map/reports?bbox=${bbox}`)).body
    expect((await at('66.98,24.85,67.02,24.89')).reports.map((r: { id: string }) => r.id)).toEqual(['KHI-2'])
    expect((await at('66.9,24.8,67.2,25')).reports).toHaveLength(3)
    for (const bad of ['', '1,2,3', '67,24,66,25', 'a,b,c,d', ',,,', '-200,0,0,1', '0,0,100,50']) expect((await s.guest.get(`/map/reports?bbox=${bad}`)).status).toBe(400)
  })

  it('counts today’s figures from public reports, at most once a minute', async () => {
    const first = (await s.guest.get('/public/today')).body
    expect(first).toMatchObject({ open: 2, working: 0, month: { received: 3 } })
    await s.deps.on('reports').insertOne(report('KHI-6', 'bilal', { createdAt: NOW - 1 }))
    s.at(NOW + 59_000)
    expect((await s.guest.get('/public/today')).body).toEqual(first)
    s.at(NOW + 61_000)
    expect((await s.guest.get('/public/today')).body.open).toBe(3)
    s.at(NOW)
    await s.deps.on('reports').deleteOne({ _id: 'KHI-6' })
  })
})

/** What this test uses of the website's own module. */
interface Website {
  listAreas(): Promise<string[]>
  listCategories(): Promise<unknown[]>
  listDepartments(): Promise<unknown[]>
  listOfficials(): Promise<unknown[]>
  listAdmins(): Promise<unknown[]>
  loadCommunity(): Promise<{ reports: { id: string }[]; citizens: { id: string }[]; engagement: object; notifications: unknown[] }>
  loadCity(): Promise<{ districts: unknown[] }>
}

describe('paging, and the website that asks', () => {
  const many = Array.from({ length: 230 }, (_, i) => report(`KHI-${1000 + i}`, 'bilal', {
    // Several share a time and a count, so the order has to be settled by more than that.
    createdAt: NOW - 100 * HOUR - Math.floor(i / 3) * 1000, confirmCount: i % 4, title: 'Filler',
  }))
  beforeAll(async () => {
    await s.deps.on('reports').insertMany([...many, report('KHI-OLD', 'ayesha', { createdAt: 1 })])
  })

  const walk = async (sort: string, limit: number) => {
    const seen: string[] = []
    let next: string | null = null
    do {
      const { body }: { body: { reports: { id: string }[]; next: string | null } } = await s.guest.get(`/reports?sort=${sort}&limit=${limit}${next ? `&cursor=${next}` : ''}`)
      expect(body.reports.length).toBeLessThanOrEqual(limit)
      seen.push(...body.reports.map((r) => r.id))
      next = body.next
    } while (next)
    return seen
  }

  it('goes through every report once, in either order', async () => {
    const all = [...many.map((r) => r._id), 'KHI-1', 'KHI-2', 'KHI-5', 'KHI-OLD'].sort()
    for (const sort of ['latest', 'most-confirmed']) {
      const seen = await walk(sort, 17)
      expect(seen).toHaveLength(all.length)
      expect([...seen].sort()).toEqual(all)
    }
    expect((await s.guest.get('/reports')).body.reports).toHaveLength(50)
  })

  it('does not shift when a new report arrives between two pages', async () => {
    const one = (await s.guest.get('/reports?limit=2')).body
    await s.deps.on('reports').insertOne(report('KHI-NEW', 'bilal', { createdAt: NOW }))
    const two = (await s.guest.get(`/reports?limit=2&cursor=${one.next}`)).body
    expect([...one.reports, ...two.reports].map((r: { id: string }) => r.id)).toEqual(['KHI-2', 'KHI-1', 'KHI-5', expect.stringMatching(/^KHI-1\d{3}$/)])
    await s.deps.on('reports').deleteOne({ _id: 'KHI-NEW' })
  })

  it('refuses a cursor or a filter it cannot read', async () => {
    const { next } = (await s.guest.get('/reports?limit=2')).body
    const made = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const bad = ['cursor=abc', `cursor=${made(['latest', 'x', 'y'])}`, `cursor=${made(['latest', 1, { $ne: null }])}`, `cursor=${made({})}`, `sort=most-confirmed&cursor=${next}`, 'sort=oldest', 'category=nothing', 'state=half', 'limit=0', 'limit=101', 'limit=ten', 'other=1', 'area=a&area=b', 'area[$ne]=x']
    for (const query of bad) expect([query, (await s.guest.get(`/reports?${query}`)).status]).toEqual([query, 400])
    expect((await s.guest.get('/reports?state=closed')).body.reports.map((r: { id: string }) => r.id)).toEqual(['KHI-5'])
  })

  /** The website's own module, against this server. `/me/community` is B4's, so it is answered here. */
  it('gives the website its community: the newest, its own reports however old, and its own lists', async () => {
    // Loaded this way, so the server's type check does not pull the whole website in after it.
    const { reading } = await vi.importActual<{ reading: Website }>('../../src/data/live/reading')
    const real = globalThis.fetch
    const asked: string[] = []
    let cookie = ''
    let side: Response | null = null
    vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
      asked.push(path)
      if (path === '/api/v1/me/community') return side!.clone()
      return real(`${s.url}${path}`, { ...init, headers: { ...init.headers, ...(cookie && { cookie }) } })
    })
    try {
      const [areas, , departments, officials] = await Promise.all([reading.listAreas!(), reading.listCategories!(), reading.listDepartments!(), reading.listOfficials!(), reading.listAdmins!()])
      expect([areas.length, departments.length, officials.length, asked.length]).toEqual([4, 2, 0, 1])

      side = new Response(JSON.stringify({ code: 'sign_in' }), { status: 401 })
      const guest = await reading.loadCommunity!()
      expect(guest.reports).toHaveLength(200)
      expect([guest.engagement, guest.notifications]).toEqual([{}, []])

      cookie = (await s.citizen('ayesha')).cookie()
      const me = { id: 'ayesha', name: 'Ayesha Siddiqui', followedAreas: ['AYESHAFOLLOWS'] }
      const engagement = { confirmed: ['KHI-2'], saved: ['KHI-5'], followed: [], helpful: [] }
      side = new Response(JSON.stringify({ citizen: me, engagement, notifications: [{ id: 'n1' }] }))
      const mine = await reading.loadCommunity!()
      expect(mine.reports.map((r) => r.id)).toEqual(expect.arrayContaining(['KHI-4', 'KHI-OLD']))
      expect(new Set(mine.reports.map((r) => r.id)).size).toBe(mine.reports.length)
      expect(mine.citizens.filter((c) => c.id === 'ayesha')).toEqual([me])
      expect(mine.engagement).toEqual({ ayesha: engagement })
      expect(mine.notifications).toHaveLength(1)
      expect((await reading.loadCity!()).districts).toHaveLength(2)

      side = new Response('{}', { status: 500 })
      await expect(reading.loadCommunity!()).rejects.toThrow()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
