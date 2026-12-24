import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isStaffNo, normaliseStaffNo } from '@/data/auth'
import { DEMO_CITIZEN_ID, seedCommunity } from '@/data/community'
import { afterPhoto } from '@/data/lifecycle'
import type { RoadSignal } from '@/domain/city'
import type { CommunitySnapshot, DepartmentId } from '@/domain/types'

const memory = new Map<string, string>()
const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) }
beforeEach(() => {
  vi.resetModules()
  memory.clear()
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', { localStorage: storage, sessionStorage: storage })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Opens the app's stores with someone at a department's desk. */
const setup = async (departmentId: DepartmentId = 'kwsc') => {
  const [{ useCommunity }, { useSession }, { useDirectory }, { useOperations }, { cityData }, { officialFor }] = await Promise.all([import('@/store/community'), import('@/store/session'), import('@/store/directory'), import('@/store/operations'), import('@/data/source'), import('@/data/staff')])
  await Promise.all([useDirectory.getState().load(), useCommunity.getState().load()])
  await useOperations.getState().load()
  const stops = [cityData.subscribe(useCommunity.getState().receive), cityData.subscribe(useOperations.getState().receive)]
  const desk = (id: DepartmentId) => useSession.getState().signInStaff(officialFor(id).id)
  desk(departmentId)
  const find = (id: string) => useCommunity.getState().reports.find((r) => r.id === id)!
  return { community: useCommunity, session: useSession, ops: useOperations, cityData, desk, find, order: (id: string) => useOperations.getState().orders[id], stop: () => stops.forEach((s) => s()) }
}
const plan = { officerId: 'kwsc-rehana', plannedFor: 1, instructions: 'Bring a clamp.' }
const proofOf = (report: { media: Parameters<typeof afterPhoto>[0] }) => afterPhoto(report.media, 'proof')!

describe('staff sign-in', () => {
  it('reads a staff number however it is typed', () => {
    expect(['kwsc 1042', ' KWSC-1042 ', 'kwsc1042', 'KWSC–1042'].map(normaliseStaffNo)).toEqual(Array(4).fill('KWSC-1042'))
    expect([isStaffNo('ke-5531'), isStaffNo('1042'), isStaffNo('KWSC-10')]).toEqual([true, false, false])
  })
  it('refuses strangers, and kills a code after three wrong tries', async () => {
    const { staffAuth } = await import('@/data/auth')
    expect(await staffAuth.requestCode('KWSC-9999')).toEqual({ ok: false })
    const sent = await staffAuth.requestCode('kwsc-1042')
    if (!sent.ok) throw new Error('A demo official could not sign in')
    expect(sent.sentTo).toBe('i•••••@kwsc.example')
    const wrong = sent.demoCode === '000000' ? '111111' : '000000'
    for (const left of [2, 1, 0]) expect(await staffAuth.verifyCode('KWSC-1042', wrong)).toEqual({ ok: false, left })
    expect(await staffAuth.verifyCode('KWSC-1042', sent.demoCode)).toEqual({ ok: false, left: 0 })
    const again = await staffAuth.requestCode('KWSC-1042')
    expect(again.ok && (await staffAuth.verifyCode('KWSC-1042', again.demoCode))).toEqual({ ok: true, officialId: 'demo-official' })
  }, 15_000)
  it('lets a code grow old', async () => {
    const { staffAuth } = await import('@/data/auth')
    const sent = await staffAuth.requestCode('KE-5531')
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60_000)
    expect(sent.ok && (await staffAuth.verifyCode('KE-5531', sent.demoCode))).toEqual({ ok: false, left: 0 })
    vi.restoreAllMocks()
  })
  it('ends after twelve hours, and keeps the citizen account apart', async () => {
    const { session } = await setup()
    const { officialIdOf, staffSession } = await import('@/store/session')
    const s = session.getState()
    expect(officialIdOf(s)).toBe('demo-official')
    expect(officialIdOf(s, s.staffSince + staffSession())).toBeNull()
    session.setState({ accountId: DEMO_CITIZEN_ID })
    session.getState().signOutStaff()
    expect(session.getState()).toMatchObject({ officialId: null, accountId: DEMO_CITIZEN_ID })
  })
})

describe('who may do what', () => {
  it('ignores citizens, strangers and other departments', async () => {
    const { community, session, ops, desk, find, stop } = await setup('kmc')
    const move = () => community.getState().moveReport('KHI-2026', { status: 'assigned', note: 'Ours now.' })
    expect(move()).toBe(false)
    expect(ops.getState().accept('KHI-2026', 'Ours now.')).toBe(false)
    session.getState().signIn(DEMO_CITIZEN_ID)
    expect(move()).toBe(false)
    desk('kwsc')
    session.setState({ staffSince: 0 })
    expect(move()).toBe(false)
    expect(find('KHI-2026').status).toBe('under_review')
    stop()
  })
  it('never lets a department skip a step, close its own work or fix without proof', async () => {
    const { community, ops, find, stop } = await setup()
    const move = community.getState().moveReport
    expect(move('KHI-2026', { status: 'resolved' })).toBe(false)
    expect(move('KHI-2041', { status: 'confirmed' })).toBe(false)
    expect(move('KHI-2026', { status: 'under_review' })).toBe(false)
    expect(move('KHI-2026', { status: 'under_review', passedTo: 'kwsc' })).toBe(false)
    expect(ops.getState().finish('KHI-2041', 'All done here.', [])).toBe(false)
    expect(find('KHI-2041').status).toBe('in_progress')
    stop()
  })
  it('changes shifts only in your own department', async () => {
    const { ops, stop } = await setup()
    ops.getState().setShift('kmc-ghulam', false)
    ops.getState().setShift('kwsc-sajid', false)
    const on = (id: string) => ops.getState().officers.find((o) => o.id === id)!.onShift
    expect([on('kmc-ghulam'), on('kwsc-sajid')]).toEqual([true, false])
    stop()
  })
})

describe('a job from start to finish', () => {
  it('is accepted, planned, worked on, proved and confirmed by the citizen', async () => {
    const { community, ops, find, order, stop } = await setup()
    vi.useFakeTimers()
    expect(ops.getState().accept('KHI-2023', 'Accepted. A water sample is taken today.', plan)).toBe(true)
    expect(order('KHI-2023')).toMatchObject({ id: 'WO-2023', officerId: 'kwsc-rehana', instructions: 'Bring a clamp.' })
    expect(find('KHI-2023')).toMatchObject({ status: 'assigned' })
    await vi.advanceTimersByTimeAsync(400)
    expect(community.getState().comments.some((c) => c.reportId === 'KHI-2023' && c.official && c.body.includes('water sample'))).toBe(true)
    expect(ops.getState().start('KHI-2023', 'The crew is digging.')).toBe(true)
    ops.getState().tick('KHI-2023', 'safe', true)
    ops.getState().tick('KHI-2023', 'safe', true)
    expect(order('KHI-2023')!.done).toEqual(['safe'])
    // The crew's own message loads its words first, which takes real time.
    vi.useRealTimers()
    await import('@/data/operations')
    vi.useFakeTimers()
    expect(ops.getState().finish('KHI-2023', 'The line is repaired.', proofOf(find('KHI-2023')))).toBe(true)
    expect(find('KHI-2023').history.at(-1)).toMatchObject({ status: 'resolved', by: 'kwsc', media: [{ fixed: true }] })
    expect(order('KHI-2023')!.done).toHaveLength(4)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(find('KHI-2023')).toMatchObject({ status: 'confirmed' })
    expect(find('KHI-2023').history.at(-1)!.by).toBe('citizen')
    stop()
  })
  it('comes back once from a neighbour who is not satisfied, and starts over', async () => {
    const { ops, find, order, stop } = await setup()
    vi.useFakeTimers()
    ops.getState().finish('KHI-2034', 'The street is dry again.', proofOf(find('KHI-2034')))
    await vi.advanceTimersByTimeAsync(15_000)
    expect(find('KHI-2034')).toMatchObject({ status: 'assigned' })
    expect(find('KHI-2034').history.at(-1)).toMatchObject({ by: 'citizen', note: expect.stringContaining('Only part of it') })
    ops.getState().plan('KHI-2034', { ...plan, officerId: 'kwsc-noor' })
    expect(find('KHI-2034').history.at(-1)).toMatchObject({ status: 'assigned', by: 'kwsc' })
    expect(order('KHI-2034')!.done).toEqual([])
    ops.getState().start('KHI-2034', 'Back on site.')
    ops.getState().finish('KHI-2034', 'The far end is clear too.', proofOf(find('KHI-2034')))
    await vi.advanceTimersByTimeAsync(15_000)
    expect(find('KHI-2034').status).toBe('confirmed')
    stop()
  })
  it('waits for a real person, and reminds them only when asked', async () => {
    const { community, ops, find, order, desk, stop } = await setup('kmc')
    vi.useFakeTimers()
    desk('kmc')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(find('KHI-2024').status).toBe('resolved')
    ops.getState().remind('KHI-2024')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(order('KHI-2024')!.remindedAt).toBeDefined()
    expect(community.getState().notifications.some((n) => n.recipientId === DEMO_CITIZEN_ID && n.reportId === 'KHI-2024' && n.title.includes('waiting for your answer'))).toBe(true)
    expect(find('KHI-2024').status).toBe('resolved')
    stop()
  })
  it('tells the author, and everyone who follows the report', async () => {
    const { community, ops, stop } = await setup('kmc')
    vi.useFakeTimers()
    // Bilal sent this one and Ayesha follows it.
    ops.getState().start('KHI-2038', 'The crew is on site. Use the other lane.')
    await vi.advanceTimersByTimeAsync(500)
    const heard = community.getState().notifications.filter((n) => n.reportId === 'KHI-2038' && n.title.includes('KMC has started') || n.title === 'A report you follow is in progress' && n.reportId === 'KHI-2038')
    expect(heard.map((n) => n.recipientId).sort()).toEqual(['bilal', DEMO_CITIZEN_ID])
    stop()
  })
})

describe('passing, declining and undoing', () => {
  it('hands a report to another department with the reason, and starts a new order there', async () => {
    const { community, ops, desk, find, order, stop } = await setup()
    expect(community.getState().moveReport('KHI-2018', { status: 'under_review', passedTo: 'kmc', note: 'The road drain is broken.' })).toBe(true)
    expect(find('KHI-2018')).toMatchObject({ departmentId: 'kmc', status: 'under_review' })
    expect(ops.getState().accept('KHI-2018', 'We will take it.')).toBe(false)
    desk('kmc')
    expect(ops.getState().accept('KHI-2018', 'We will take it from here.')).toBe(true)
    expect(order('KHI-2018')).toMatchObject({ departmentId: 'kmc', officerId: null })
    expect(order('KHI-2018')!.log).toHaveLength(1)
    stop()
  })
  it('closes a declined report for good', async () => {
    const { community, find, stop } = await setup()
    expect(community.getState().moveReport('KHI-1999', { status: 'rejected', note: 'On private property. Please ask the owner.' })).toBe(true)
    expect(find('KHI-1999').status).toBe('rejected')
    expect(community.getState().moveReport('KHI-1999', { status: 'assigned' })).toBe(false)
    stop()
  })
  it('puts everything back when the server refuses', async () => {
    const { ops, cityData, find, order, stop } = await setup()
    vi.spyOn(cityData, 'moveReport').mockRejectedValueOnce(new Error('offline'))
    vi.spyOn(cityData, 'saveOrder').mockRejectedValueOnce(new Error('offline'))
    ops.getState().accept('KHI-2026', 'Accepted. A crew is coming.', plan)
    await vi.waitFor(() => expect(find('KHI-2026').status).toBe('under_review'))
    expect(find('KHI-2026').history).toHaveLength(2)
    expect(order('KHI-2026')).toBeUndefined()
    stop()
  })
  it('keeps private lines private and posts shared ones', async () => {
    const { community, ops, order, stop } = await setup()
    const count = () => community.getState().comments.filter((c) => c.reportId === 'KHI-2041').length
    const before = count()
    ops.getState().write('KHI-2041', 'Second pump is late.', false)
    expect(count()).toBe(before)
    ops.getState().write('KHI-2041', 'One lane is open again.', true)
    expect(count()).toBe(before + 1)
    expect(order('KHI-2041')!.log.slice(-2).map((l) => l.shared)).toEqual([false, true])
    stop()
  })
})

describe('road notices', () => {
  it('reach the city’s readings at once, and come down with the report', async () => {
    const { find, stop } = await setup()
    const [{ useCity }, { useNotices, noticeIdFor }, { activeSignals }] = await Promise.all([import('@/store/city'), import('@/store/notices'), import('@/domain/city')])
    await useCity.getState().load()
    const before = useCity.getState().signals.length
    const id = noticeIdFor('KHI-2040')
    const notice: RoadSignal = { id, kind: 'road', hazard: 'closed', until: 'Tonight', title: 'Closed for repairs', area: 'Gulshan-e-Iqbal', at: [24.91, 67.1], path: [[24.91, 67.1], [24.92, 67.1]], note: '', updatedAt: 1, reportIds: ['KHI-2040'] }
    useNotices.getState().put(notice)
    useNotices.getState().put(notice)
    expect(useCity.getState().signals).toHaveLength(before + 1)
    const seen = (status: 'assigned' | 'confirmed') => activeSignals(useCity.getState().signals, [{ ...find('KHI-2040'), status }]).some((s) => s.id === id)
    expect([seen('assigned'), seen('confirmed')]).toEqual([true, false])
    useNotices.getState().remove(id)
    expect(useCity.getState().signals).toHaveLength(before)
    stop()
  })
})

describe('data saved before phase 6', () => {
  it('gains the new reports, and work orders for whatever this browser already holds', async () => {
    const now = Date.now()
    const fresh = seedCommunity(now)
    const old: CommunitySnapshot = { ...fresh, reports: fresh.reports.filter((r) => !['KHI-2009', 'KHI-2007'].includes(r.id)).map((r) => (r.id === 'KHI-2041' ? { ...r, confirmCount: 999 } : r)) }
    memory.set('citypulse.community', JSON.stringify({ state: { ...old, status: 'ready' }, version: 3 }))
    const { community, ops, stop } = await setup()
    expect(community.getState().reports).toHaveLength(fresh.reports.length)
    expect(community.getState().reports.find((r) => r.id === 'KHI-2041')!.confirmCount).toBe(999)
    expect(ops.getState().orders['KHI-2009']).toMatchObject({ officerId: 'kwsc-sajid' })
    stop()
  })
})
