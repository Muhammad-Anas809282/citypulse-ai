import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CITIZEN_ID, seedCommunity } from '@/data/community'
import { demoApplicant, seedPlatform } from '@/data/platform'
import { samples } from '@/data/samples'
import { brokenAt } from '@/domain/audit'
import { defaultRules, openCases, type ModerationCase } from '@/domain/platform'
import type { CommunitySnapshot } from '@/domain/types'
import { addZone, mergeZone } from '@/domain/zones'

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

/** Opens every store the way the app does, with an administrator signed in. */
const setup = async () => {
  const [{ useCommunity, publicReports }, { useSession }, { useDirectory }, { useOperations }, { usePlatform }, { useCity }, { cityData }, admin] = await Promise.all([
    import('@/store/community'), import('@/store/session'), import('@/store/directory'), import('@/store/operations'), import('@/store/platform'), import('@/store/city'), import('@/data/source'), import('@/store/admin'),
  ])
  await Promise.all([usePlatform.getState().load(), useDirectory.getState().load(), useCommunity.getState().load(), useCity.getState().load()])
  await useOperations.getState().load()
  const stops = [cityData.subscribe(useCommunity.getState().receive), cityData.subscribe(useOperations.getState().receive), cityData.subscribe(usePlatform.getState().receive), admin.watchSignIns()]
  const find = (id: string) => useCommunity.getState().reports.find((r) => r.id === id)!
  const cases = () => openCases(useCommunity.getState().reports, useCommunity.getState().comments, usePlatform.getState().flags)
  const caseOf = (id: string): ModerationCase => cases().find((c) => c.id === id)!
  const heard = (who: string) => useCommunity.getState().notifications.filter((n) => n.recipientId === who).at(-1)
  const log = () => usePlatform.getState().audit
  useSession.getState().signInAdmin('demo-admin')
  return { community: useCommunity, publicReports, session: useSession, directory: useDirectory, ops: useOperations, platform: usePlatform, city: useCity, cityData, admin, find, cases, caseOf, heard, log, stop: () => stops.forEach((s) => s()) }
}
const sameAsReport = (c: ModerationCase) => ({ category: c.report.category, severity: c.report.severity, departmentId: c.report.departmentId })

describe('who may do it', () => {
  it('nobody but a signed-in administrator, and never after the session has run out', async () => {
    const { session, admin, caseOf, find, log, platform, stop } = await setup()
    const { useCommunity } = await import('@/store/community')
    const item = caseOf('held-KHI-2042')
    const before = log().length
    const refuse = () => {
      expect(admin.passReport(item, sameAsReport(item), '')).toBe(false)
      expect(admin.pauseCitizen(useCommunity.getState().citizens[1]!, 7, 'No reason at all.')).toBe(false)
      expect(admin.saveSettings({ signUps: false }, { label: 'x', before: '', after: '' })).toBe(false)
      expect(useCommunity.getState().setCommentRemoved('c9', true)).toBeNull()
    }
    session.setState({ role: 'citizen', accountId: DEMO_CITIZEN_ID })
    refuse()
    session.getState().signInStaff('demo-official')
    refuse()
    session.setState({ role: 'admin', staffSince: 0 })
    refuse()
    expect(find('KHI-2042').status).toBe('submitted')
    expect(platform.getState().settings.signUps).toBe(true)
    expect(log().slice(before).every((e) => e.action.startsWith('Signed'))).toBe(true)
    stop()
  })
  it('writes who came and went', async () => {
    const { session, log, stop } = await setup()
    session.getState().signInStaff('demo-official')
    session.getState().signOutStaff()
    expect(log().slice(-3).map((e) => `${e.actor}: ${e.action}`)).toEqual(['Sana Baloch: Signed in', 'Imran Qureshi: Signed in', 'Imran Qureshi: Signed out'])
    // Leaving one desk does not close the other.
    expect(session.getState().adminId).toBe('demo-admin')
    stop()
  })
})

describe('held reports', () => {
  it('stay away from departments and neighbours until a moderator lets them through', async () => {
    const { community, publicReports, admin, caseOf, find, heard, log, stop } = await setup()
    vi.useFakeTimers()
    const seen = () => publicReports(community.getState().reports, 'bilal').some((r) => r.id === 'KHI-2042')
    expect(seen()).toBe(false)
    const item = caseOf('held-KHI-2042')
    expect(admin.passReport(item, { ...sameAsReport(item), severity: 'high' }, '')).toBe(true)
    expect(find('KHI-2042')).toMatchObject({ status: 'under_review', severity: 'high', departmentId: 'kwsc' })
    expect(find('KHI-2042').history.at(-1)!.by).toBe('moderator')
    expect(seen()).toBe(true)
    await vi.advanceTimersByTimeAsync(300)
    expect(heard('nadia')).toMatchObject({ title: 'A moderator passed your report on', reportId: 'KHI-2042' })
    expect(log().at(-1)).toMatchObject({ action: 'Corrected a report and let it through', changes: [{ label: 'Severity', before: 'moderate', after: 'high' }] })
    stop()
  })
  it('cannot be touched by a department first', async () => {
    const { community, session, ops, stop } = await setup()
    session.getState().signInStaff('demo-official')
    expect(community.getState().moveReport('KHI-2042', { status: 'assigned', note: 'Ours.' })).toBe(false)
    expect(ops.getState().accept('KHI-2042', 'Ours.')).toBe(false)
    stop()
  })
  it('reach the desk of the department they were moved to, as news', async () => {
    const { admin, caseOf, find, stop } = await setup()
    const { deskAlerts } = await import('@/domain/operations')
    const item = caseOf('held-KHI-2044')
    admin.passReport(item, { ...sameAsReport(item), departmentId: 'traffic' }, '')
    expect(find('KHI-2044').history.at(-1)).toMatchObject({ passedTo: 'traffic' })
    const alerts = deskAlerts([find('KHI-2044')], Date.now() + 1)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ kind: 'new' })
    expect(Date.now() - alerts[0]!.at).toBeLessThan(5000)
    stop()
  })
  it('vanish for everyone but the author when they are turned down', async () => {
    const { community, publicReports, admin, caseOf, cases, platform, stop } = await setup()
    admin.refuseReport(caseOf('held-KHI-2043'), 'This is an advert.')
    const visible = (who: string) => publicReports(community.getState().reports, who).some((r) => r.id === 'KHI-2043')
    expect([visible('bilal'), visible('quickdeals')]).toEqual([false, true])
    expect(cases().some((c) => c.report.id === 'KHI-2043')).toBe(false)
    expect(platform.getState().flags.at(-1)!.decision).toMatchObject({ kept: false, by: 'Sana Baloch' })
    stop()
  })
  it('are made when the AI is less sure than administrators want', async () => {
    const { community, session, admin, find, stop } = await setup()
    const [{ readReport }, { composeReport, startChoices }, { categories }] = await Promise.all([import('@/data/ai/triage'), import('@/domain/reporting'), import('@/data/karachi')])
    const { media, body, area, place, position } = samples[0]!
    const draft = { media: [{ ...media, id: 'm1' }], body, area, place, position }
    const triage = readReport({ draft, categories, reports: [] })
    const written = () => composeReport(draft, startChoices(triage, categories) as Parameters<typeof composeReport>[1], triage, categories, DEMO_CITIZEN_ID, Date.now())
    const citizen = () => session.setState({ role: 'citizen', accountId: DEMO_CITIZEN_ID })
    citizen()
    expect((await community.getState().submitReport(written())).triage!.verdict).toBe('clear')
    session.setState({ role: 'admin' })
    admin.saveSettings({ sure: 0.99 }, { label: 'Sure', before: '60%', after: '99%' })
    citizen()
    const held = await community.getState().submitReport(written())
    expect(held.triage!.verdict).toBe('review')
    vi.useFakeTimers()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(find(held.id).status).toBe('submitted')
    stop()
  }, 15_000)
})

describe('comments', () => {
  it('are flagged by the AI, removed by a person, and the author is told why', async () => {
    const { community, session, admin, cases, heard, stop } = await setup()
    vi.useFakeTimers()
    session.setState({ role: 'citizen', accountId: 'bilal' })
    community.getState().addComment('KHI-2030', 'What a bunch of idiots.')
    await vi.advanceTimersByTimeAsync(3000)
    session.setState({ role: 'admin' })
    const item = cases().find((c) => c.comment?.authorId === 'bilal')!
    expect(item.flags[0]).toMatchObject({ by: 'ai', reason: 'insult', words: ['idiots'] })
    expect(admin.judgeComment(item, false, 'It insults someone.')).toBe(true)
    await vi.advanceTimersByTimeAsync(300)
    expect(community.getState().comments.find((c) => c.id === item.comment!.id)!.removed).toBe(true)
    expect(heard('bilal')).toMatchObject({ title: 'A moderator removed your comment' })
    expect(cases().some((c) => c.id === item.id)).toBe(false)
    stop()
  })
  it('are left alone when administrators switch the reading off', async () => {
    const { community, session, admin, cases, stop } = await setup()
    vi.useFakeTimers()
    const before = cases().length
    admin.saveSettings({ readComments: false }, { label: 'AI reads comments', before: 'On', after: 'Off' })
    session.setState({ role: 'citizen', accountId: 'bilal' })
    community.getState().addComment('KHI-2030', 'What a bunch of idiots.')
    await vi.advanceTimersByTimeAsync(3000)
    expect(cases()).toHaveLength(before)
    stop()
  })
  it('can be questioned by a neighbour once, and kept without a word to anyone', async () => {
    const { admin, cases, community, heard, stop } = await setup()
    admin.sendFlag({ kind: 'comment', targetId: 'c14', by: 'zainab', reason: 'false' })
    admin.sendFlag({ kind: 'comment', targetId: 'c14', by: 'zainab', reason: 'insult' })
    const item = cases().find((c) => c.id === 'comment-c14')!
    expect(item.flags).toHaveLength(1)
    const before = heard('saad')
    admin.judgeComment(item, true)
    expect(community.getState().comments.find((c) => c.id === 'c14')!.removed).toBeFalsy()
    expect(heard('saad')).toBe(before)
    stop()
  })
})

describe('appeals', () => {
  it('open a report again, at another department if need be', async () => {
    const { platform, admin, find, heard, stop } = await setup()
    vi.useFakeTimers()
    admin.sendAppeal({ reportId: 'KHI-1996', citizenId: DEMO_CITIZEN_ID, body: ' The pole number is 0417. ' })
    const mine = platform.getState().appeals.at(-1)!
    expect(mine.body).toBe('The pole number is 0417.')
    expect(admin.answerAppeal(mine, true, 'The pole is named now. Please look again.', 'kmc')).toBe(true)
    expect(find('KHI-1996')).toMatchObject({ status: 'under_review', departmentId: 'kmc' })
    await vi.advanceTimersByTimeAsync(300)
    expect(heard(DEMO_CITIZEN_ID)).toMatchObject({ title: 'Your report is open again' })
    // Answered once is answered.
    expect(admin.answerAppeal(platform.getState().appeals.at(-1)!, false, 'Changed my mind about it.')).toBe(false)
    stop()
  })
  it('can leave the decision as it was', async () => {
    const { platform, admin, find, log, stop } = await setup()
    admin.answerAppeal(platform.getState().appeals[0]!, false, 'The land record shows the shop owns it.')
    expect(find('KHI-1998').status).toBe('rejected')
    expect(log().at(-1)).toMatchObject({ action: 'Kept a decision after an appeal', target: { id: 'KHI-1998' } })
    stop()
  })
})

describe('staff access', () => {
  it('goes from a request to a desk, and is taken away at once', async () => {
    const { platform, admin, directory, session, stop } = await setup()
    const { staffAuth } = await import('@/data/auth')
    await admin.askForAccess(demoApplicant)
    await admin.askForAccess(demoApplicant)
    const asked = platform.getState().requests.filter((r) => r.staffNo === demoApplicant.staffNo)
    expect(asked).toHaveLength(1)
    expect(await staffAuth.requestCode(demoApplicant.staffNo)).toEqual({ ok: false })
    expect(admin.answerRequest(asked[0]!, true, '', 'kwsc-east')).toBe(true)
    const sent = await staffAuth.requestCode('kwsc 1163')
    if (!sent.ok) throw new Error('The new official could not sign in')
    expect(sent.sentTo).toBe('d•••••@kwsc.example')
    const entry = await staffAuth.verifyCode('KWSC-1163', sent.demoCode)
    expect(entry).toEqual({ ok: true, officialId: 'official-kwsc-1163' })
    session.getState().signInStaff('official-kwsc-1163')
    session.setState({ role: 'admin' })
    const official = directory.getState().staff.find((o) => o.staffNo === 'KWSC-1163')!
    expect(admin.setAccess(official, false, 'Moved to another department.')).toBe(true)
    expect(session.getState()).toMatchObject({ officialId: null, adminId: 'demo-admin' })
    expect(await staffAuth.requestCode('KWSC-1163')).toEqual({ ok: false, revoked: true })
    expect(directory.getState().officials).not.toContain(official)
    admin.setAccess(official, true)
    expect((await staffAuth.requestCode('KWSC-1163')).ok).toBe(true)
    stop()
  }, 20_000)
  it('is never given twice for one number', async () => {
    const { platform, admin, stop } = await setup()
    const twin = platform.getState().requests.find((r) => r.staffNo === 'TP-1290')!
    expect(admin.answerRequest(twin, true, 'Sure about this one.', 'traffic-south')).toBe(false)
    expect(admin.answerRequest(twin, false, 'The number belongs to someone else.')).toBe(true)
    expect(platform.getState().requests.find((r) => r.id === twin.id)!.decision!.approved).toBe(false)
    stop()
  })
  it('lets administrators in with their own number', async () => {
    const { staffAuth } = await import('@/data/auth')
    const sent = await staffAuth.requestCode('cp 0001')
    expect(sent.ok && (await staffAuth.verifyCode('CP-0001', sent.demoCode))).toEqual({ ok: true, adminId: 'demo-admin' })
  })
})

describe('citizens', () => {
  it('can read but not take part while paused, and take part again after', async () => {
    const { community, session, admin, heard, stop } = await setup()
    vi.useFakeTimers()
    const bilal = () => community.getState().citizens.find((c) => c.id === 'bilal')!
    admin.pauseCitizen(bilal(), 7, 'Adverts under several reports.')
    await vi.advanceTimersByTimeAsync(300)
    expect(heard('bilal')).toMatchObject({ kind: 'account', title: expect.stringContaining('paused until') })
    session.setState({ role: 'citizen', accountId: 'bilal' })
    const count = community.getState().comments.length
    community.getState().addComment('KHI-2030', 'Still here.')
    community.getState().toggle('save', 'KHI-2030')
    expect(community.getState().comments).toHaveLength(count)
    expect(community.getState().engagement.bilal!.saved).toEqual([])
    session.setState({ role: 'admin' })
    admin.restoreCitizen(bilal())
    session.setState({ role: 'citizen' })
    community.getState().toggle('save', 'KHI-2030')
    expect(community.getState().engagement.bilal!.saved).toEqual(['KHI-2030'])
    stop()
  })
})

describe('departments, zones and rules', () => {
  it('adds a department that owns a problem, has an office and can be given officers', async () => {
    const { admin, directory, city, platform, ops, log, stop } = await setup()
    expect(admin.saveDepartment({ name: 'Karachi Parks and Horticulture', shortName: 'Parks', remit: 'Trees and parks' }, ['safety'])).toBe(true)
    expect(directory.getState().departments.at(-1)).toMatchObject({ id: 'parks' })
    expect(directory.getState().categories.find((c) => c.id === 'safety')!.departmentId).toBe('parks')
    expect(city.getState().zones.filter((z) => z.departmentId === 'parks')).toMatchObject([{ districts: expect.arrayContaining(['south', 'malir']) }])
    expect(log().at(-1)!.changes).toEqual([{ label: 'Public safety', before: 'Commissioner', after: 'Parks' }])
    expect(admin.saveDepartment({ name: 'Another one', shortName: 'parks', remit: 'Copies' }, [])).toBe(false)
    admin.addOfficer({ id: 'parks-1', name: 'Tahira Bugti', post: 'Crew lead', departmentId: 'parks', zoneId: 'parks-city', skills: ['safety'], capacity: 3, onShift: true, at: [24.9, 67] })
    expect(ops.getState().officers.at(-1)!.name).toBe('Tahira Bugti')
    expect(platform.getState().owners).toEqual({ safety: 'parks' })
    stop()
  })
  it('moves reports and officers with a boundary', async () => {
    const { admin, city, ops, stop } = await setup()
    const made = addZone(city.getState().zones, 'kwsc', 'KWSC Coast')
    const next = mergeZone(made.zones.map((z) => (z.id === made.id ? { ...z, districts: ['keamari' as const] } : z.id === 'kwsc-west' ? { ...z, districts: ['west' as const] } : z)), 'kwsc-south', 'kwsc-east')
    admin.saveZones(next, 'kwsc', { 'kwsc-south': 'kwsc-east' })
    expect(city.getState().zones).toEqual(next)
    expect(ops.getState().officers.find((o) => o.id === 'kwsc-faisal')!.zoneId).toBe('kwsc-east')
    expect(ops.getState().officers.find((o) => o.id === 'kmc-lubna')!.zoneId).toBe('kmc-south')
    stop()
  })
  it('puts new rules in force, keeps them after a reload and refuses broken ones', async () => {
    const { admin, stop } = await setup()
    const strict = { ...defaultRules, targets: { ...defaultRules.targets, critical: 2 } }
    expect(admin.saveRules({ ...defaultRules, points: { ...defaultRules.points, people: 90 } }, [], '')).toBe(false)
    expect(admin.saveRules(strict, [{ label: 'Critical target', before: '4 hours', after: '2 hours' }], 'Rain')).toBe(true)
    expect((await import('@/domain/report')).targetHours.critical).toBe(2)
    stop()
    vi.resetModules()
    await import('@/store/platform')
    expect((await import('@/domain/report')).targetHours.critical).toBe(2)
  })
})

describe('when the server refuses', () => {
  it('puts everything back, and the log says so without losing its seal', async () => {
    const { community, admin, cityData, caseOf, find, cases, log, stop } = await setup()
    vi.spyOn(cityData, 'decide').mockRejectedValue(new Error('offline'))
    admin.refuseReport(caseOf('held-KHI-2042'), 'Not a problem the city can fix.')
    admin.pauseCitizen(community.getState().citizens[1]!, null, 'Pressed by mistake.')
    await vi.waitFor(() => expect(find('KHI-2042').status).toBe('submitted'))
    expect(community.getState().citizens[1]!.suspension).toBeUndefined()
    expect(cases().some((c) => c.id === 'held-KHI-2042')).toBe(true)
    expect(log().slice(-2).map((e) => e.action)).toEqual(['Took back: turned a report down', 'Took back: paused an account'])
    expect(brokenAt(log())).toBeNull()
    stop()
  })
})

describe('data saved before phase 7', () => {
  it('gains the new reports and people, and keeps what was changed', async () => {
    const fresh = seedCommunity(Date.now())
    const old: CommunitySnapshot = { ...fresh, citizens: fresh.citizens.filter((c) => c.id !== 'quickdeals'), reports: fresh.reports.filter((r) => Number(r.id.slice(4)) < 2042).map((r) => (r.id === 'KHI-2041' ? { ...r, confirmCount: 999 } : r)) }
    memory.set('citypulse.community', JSON.stringify({ state: { ...old, status: 'ready' }, version: 4 }))
    memory.set('citypulse.platform', JSON.stringify({ state: { ...seedPlatform(Date.now()), settings: { signUps: false }, status: 'ready' }, version: 1 }))
    const { community, platform, cases, stop } = await setup()
    expect(community.getState().reports).toHaveLength(fresh.reports.length)
    expect(community.getState().citizens).toHaveLength(fresh.citizens.length)
    expect(community.getState().reports.find((r) => r.id === 'KHI-2041')!.confirmCount).toBe(999)
    expect(cases().filter((c) => c.kind === 'held')).toHaveLength(3)
    expect(platform.getState().settings).toMatchObject({ signUps: false, staffHours: 12 })
    stop()
  })
})
