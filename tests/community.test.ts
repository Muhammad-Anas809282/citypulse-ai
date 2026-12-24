import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isMobile, normalisePhone } from '@/data/auth'
import { DEMO_CITIZEN_ID, seedCommunity } from '@/data/community'
import { areas, categories, departments, sampleReports } from '@/data/karachi'
import {
  buildFeed, canConfirm, commentCount, commentProblem, identify, inboxFor, isOpen, nameProblem, needsConfirmation,
  searchCommunity, threadComments, WELL_CONFIRMED, type FeedFilter,
} from '@/domain/community'
import { childScreens, itemAt, locate } from '@/config/navigation'
import { safeNext } from '@/lib/nextPath'
import { timeAgo } from '@/lib/time'

const NOW = 1_800_000_000_000
const data = seedCommunity(NOW)
const viewer = data.citizens.find((c) => c.id === DEMO_CITIZEN_ID)!
const all: FeedFilter = { sort: 'latest', state: 'all', area: null, category: null }

describe('seed data', () => {
  const ids = { citizens: data.citizens.map((c) => c.id), reports: data.reports.map((r) => r.id), departments: departments.map((d) => d.id) as string[] }

  it('uses unique ids', () => {
    for (const list of [ids.citizens, ids.reports, data.comments.map((c) => c.id), data.notifications.map((n) => n.id)]) expect(new Set(list).size).toBe(list.length)
  })
  it('links every report to a real person, area, category and the department that owns it', () => {
    for (const r of data.reports) {
      expect(ids.citizens, r.id).toContain(r.authorId)
      expect(areas, r.id).toContain(r.area)
      expect(categories.find((c) => c.id === r.category)?.departmentId, r.id).toBe(r.departmentId)
      expect(r.media.every((m) => m.alt), r.id).toBe(true)
    }
  })
  it('links comments, replies, engagement and notifications', () => {
    for (const c of data.comments) {
      const report = data.reports.find((r) => r.id === c.reportId)!
      expect(c.official ? ids.departments : ids.citizens, c.id).toContain(c.authorId)
      if (c.official) expect(c.authorId, c.id).toBe(report.departmentId)
      if (c.parentId) expect(data.comments.find((p) => p.id === c.parentId)?.reportId, c.id).toBe(c.reportId)
      expect(c.createdAt, `${c.id} is older than its report`).toBeGreaterThan(report.createdAt)
    }
    for (const e of Object.values(data.engagement)) for (const id of [...e.confirmed, ...e.saved, ...e.followed]) expect(ids.reports).toContain(id)
    for (const n of data.notifications) if (n.reportId) expect(ids.reports).toContain(n.reportId)
  })
  it('never lets a person confirm their own report', () => {
    for (const [person, e] of Object.entries(data.engagement)) {
      for (const id of e.confirmed) expect(data.reports.find((r) => r.id === id)?.authorId, `${person} on ${id}`).not.toBe(person)
    }
  })
  it('agrees with the design system examples from phase 1', () => {
    for (const s of sampleReports) expect(data.reports.find((r) => r.id === s.id)).toMatchObject({ title: s.title, area: s.area, category: s.category, severity: s.severity, status: s.status })
  })
})

describe('feed', () => {
  it('filters by area, category and state', () => {
    expect(buildFeed(data.reports, { ...all, area: 'Lyari' }, null, NOW).map((r) => r.id)).toEqual(['KHI-2029', 'KHI-2002', 'KHI-1999'])
    expect(buildFeed(data.reports, { ...all, category: 'signal' }, null, NOW).every((r) => r.category === 'signal')).toBe(true)
    expect(buildFeed(data.reports, { ...all, state: 'open' }, null, NOW).every(isOpen)).toBe(true)
    const split = (['open', 'closed'] as const).map((state) => buildFeed(data.reports, { ...all, state }, null, NOW).length)
    expect(split[0]! + split[1]!).toBe(data.reports.length)
  })
  it('sorts by time and by confirmations without changing the source', () => {
    const before = data.reports.map((r) => r.id)
    const latest = buildFeed(data.reports, all, null, NOW).map((r) => r.createdAt)
    expect(latest).toEqual([...latest].sort((a, b) => b - a))
    expect(buildFeed(data.reports, { ...all, sort: 'most-confirmed' }, null, NOW)[0]?.id).toBe('KHI-2041')
    expect(data.reports.map((r) => r.id)).toEqual(before)
  })
  it('puts the home area higher for the person who lives there', () => {
    const rank = (who: typeof viewer | null) => buildFeed(data.reports, { ...all, sort: 'for-you' }, who, NOW).findIndex((r) => r.id === 'KHI-2040')
    expect(rank(viewer)).toBeLessThan(rank(null))
  })
  it('asks for confirmations only where they help', () => {
    const asked = needsConfirmation(data.reports, viewer, data.engagement[viewer.id]!)
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.every((r) => canConfirm(r, viewer.id) && r.confirmCount < WELL_CONFIRMED)).toBe(true)
  })
})

describe('people and comments', () => {
  it('hides a private name from others, never from the owner', () => {
    const hina = data.citizens.find((c) => c.id === 'hina')
    expect(identify(hina, DEMO_CITIZEN_ID)).toEqual({ name: 'A resident of Nazimabad', profileId: null })
    expect(identify(hina, 'hina').name).toBe('Hina Tariq')
    expect(searchCommunity('hina', data, areas, categories).people).toEqual([])
  })
  it.each([['', 'Write'], ['   ', 'Write'], ['x'.repeat(401), 'Shorten'], ['ring 0300 1234567', 'phone'], ['+92-300-1234567', 'phone'], ['id 42101-1234567-1', 'CNIC']])('refuses %j', (body, reason) => {
    expect(commentProblem(body)).toContain(reason)
  })
  it.each(['Closed until 10 pm', 'KHI-2041 is the same drain', 'Route 11-C, 1200 metres'])('accepts %j', (body) => expect(commentProblem(body)).toBeNull())
  it('puts official updates first and nests replies', () => {
    const threads = threadComments(data.comments, 'KHI-2041')
    expect(threads[0]?.official).toBe(true)
    expect(threads.find((t) => t.id === 'c2')?.replies.map((r) => r.id)).toEqual(['c3', 'c4'])
  })
  it('keeps a deleted comment only while it has replies, and stops counting it', () => {
    const gone = data.comments.map((c) => (c.id === 'c2' || c.id === 'c5' ? { ...c, deleted: true } : c))
    const ids = threadComments(gone, 'KHI-2041').map((t) => t.id)
    expect(ids).toContain('c2')
    expect(ids).not.toContain('c5')
    expect(commentCount(gone, 'KHI-2041')).toBe(3)
  })
  it('checks names', () => {
    expect(nameProblem('A')).toBeTruthy()
    expect(nameProblem('Bilal 99')).toBeTruthy()
    expect(nameProblem('Zainab Baloch')).toBeNull()
  })
})

describe('search, inbox and helpers', () => {
  const find = (q: string) => searchCommunity(q, data, areas, categories)
  it('finds reports by id, words and category, and areas however they are typed', () => {
    expect(find('khi-2041').reports[0]?.id).toBe('KHI-2041')
    expect(find('manhole nipa').reports.map((r) => r.id)).toEqual(['KHI-2038'])
    expect(find('gulshan e iqbal').areas).toEqual(['Gulshan-e-Iqbal'])
    expect(find('streetlight').reports.length).toBeGreaterThan(1)
    expect(find('  ')).toEqual({ reports: [], people: [], areas: [] })
  })
  it('filters the inbox', () => {
    expect(inboxFor(data.notifications, DEMO_CITIZEN_ID, 'unread')).toHaveLength(4)
    expect(inboxFor(data.notifications, DEMO_CITIZEN_ID, 'area').every((n) => n.kind === 'area_alert')).toBe(true)
    expect(inboxFor(data.notifications, 'bilal')).toEqual([])
  })
  it('reads Pakistani mobile numbers in any common form', () => {
    for (const n of ['03001234567', '0300 1234567', '+92 300 1234567', '92-300-1234567']) expect(normalisePhone(n)).toBe('03001234567')
    expect(isMobile('0213 1234567')).toBe(false)
  })
  it('only returns people to paths inside the app', () => {
    expect(safeNext('/citizen/saved')).toBe('/citizen/saved')
    for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example']) expect(safeNext(bad)).toBe('/citizen/feed')
  })
  it('writes times people can read', () => {
    expect(timeAgo(NOW - 5 * 60_000, NOW)).toBe('5 min ago')
    expect(timeAgo(NOW - 26 * 3_600_000, NOW)).toBe('Yesterday')
    expect(timeAgo(NOW + 5000, NOW)).toBe('Just now')
  })
  it('knows the parent of every child screen', () => {
    expect(childScreens.filter((c) => !itemAt(c.parent))).toEqual([])
    expect(locate('/citizen/incidents/KHI-2041')).toMatchObject({ label: 'Report', requires: 'feed.view', item: { path: '/citizen/feed' } })
  })
})

describe('community store', () => {
  beforeEach(() => {
    vi.resetModules()
    const memory = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
  })
  const setup = async () => {
    const { useCommunity } = await import('@/store/community')
    const { useSession } = await import('@/store/session')
    const { cityData } = await import('@/data/source')
    await useCommunity.getState().load()
    useSession.getState().signIn(DEMO_CITIZEN_ID)
    return { store: useCommunity, session: useSession, cityData, count: () => useCommunity.getState().reports.find((r) => r.id === 'KHI-2041')!.confirmCount }
  }

  it('counts a confirmation once and takes it back', async () => {
    const { store, count } = await setup()
    const start = count()
    store.getState().toggle('confirm', 'KHI-2041')
    expect(count()).toBe(start + 1)
    store.getState().toggle('confirm', 'KHI-2041')
    expect(count()).toBe(start)
  })
  it('ignores guests and staff roles', async () => {
    const { store, session, count } = await setup()
    const start = count()
    session.getState().setRole('official')
    store.getState().toggle('confirm', 'KHI-2041')
    session.getState().browseAsGuest()
    store.getState().toggle('confirm', 'KHI-2041')
    store.getState().addComment('KHI-2041', 'Hello')
    expect(count()).toBe(start)
    expect(store.getState().comments).toHaveLength(data.comments.length)
  })
  it('undoes a change the server refuses', async () => {
    const { store, cityData, count } = await setup()
    const start = count()
    vi.spyOn(cityData, 'setEngagement').mockRejectedValueOnce(new Error('offline'))
    store.getState().toggle('confirm', 'KHI-2041')
    expect(count()).toBe(start + 1)
    await vi.waitFor(() => expect(count()).toBe(start))
  })
  it('respects alert settings when an update arrives', async () => {
    const { store } = await setup()
    const notification = { id: 'x1', recipientId: DEMO_CITIZEN_ID, kind: 'reply' as const, title: 'T', body: 'B', createdAt: NOW, read: false }
    store.getState().updateCitizen(DEMO_CITIZEN_ID, { alerts: { replies: false, statusChanges: true, areaAlerts: true } })
    store.getState().receive({ type: 'notification', notification })
    expect(store.getState().notifications.some((n) => n.id === 'x1')).toBe(false)
    store.getState().receive({ type: 'notification', notification: { ...notification, id: 'x2', kind: 'official' } })
    expect(store.getState().notifications.some((n) => n.id === 'x2')).toBe(true)
  })
})
