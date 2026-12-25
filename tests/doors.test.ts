import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CITIZEN_ID } from '@/data/community'
import { modeRules, nextDeparture } from '@/domain/commute'
import { conditionsOn, waterLevel } from '@/domain/conditions'
import { askWhenUnsure } from '@/domain/reporting'
import { isLate } from '@/domain/explorer'
import { mayAnswer } from '@/domain/community'
import { mayHandle, visitSlots } from '@/domain/operations'
import { stepMessages } from '@/domain/messages'
import type { RoadSignal } from '@/domain/city'
import type { Report } from '@/domain/types'
import { readingOf } from '@/lib/useReading'

/* ---------- Nothing goes round the doors ---------- */

/** What a real server, or a real model, can stand behind. */
const doors = ['source', 'useCityData', 'auth', 'mediaStore', 'ai/readings/risks', 'ai/readings/evidence', 'ai/readings/findings', 'ai/readings/forecast', 'ai/readings/draft', 'ai/triage', 'ai/insights', 'ai/routeAnalyst', 'routing/service']
/** Facts about Karachi that ship with either build. */
const facts = ['places', 'destinations', 'sampleTrips', 'routing/beside']
/** Everything else, by file, with the reason. */
const allowed: Record<string, string[]> = {
  // The words of a commute alert, until a server sends them.
  'src/app/commuteWatch.ts': ['commuteAlerts'],
  'src/components/commute/CommutePanel.tsx': ['commuteAlerts'],
  // Starting points that an official edits before sending.
  'src/components/department/dialogs.tsx': ['lifecycle', 'operations'],
  'src/components/department/NextStep.tsx': ['lifecycle'],
  // The demo itself: its people, its story, its samples and its drawn photos.
  'src/app/demo.ts': ['community', 'platform', 'staff'],
  'src/app/guide/facts.ts': ['story'],
  'src/app/guide/rehearse.ts': ['story'],
  'src/app/guide/script.ts': ['story'],
  'src/app/guide/stage.ts': ['story'],
  'src/pages/public/Demo.tsx': ['story'],
  'src/pages/auth/StaffRequest.tsx': ['platform'],
  'src/components/department/ProofPicker.tsx': ['lifecycle'],
  // Only a live build has a second administrator, and a log that a server seals.
  'src/components/admin/Proposals.tsx': ['live/admin'],
  'src/components/admin/ServerSeal.tsx': ['live/admin'],
  // Push alerts exist only with a server, so they speak to it directly.
  'src/lib/push.ts': ['live/http'],
  'src/components/landing/Stage.tsx': ['samples'],
  'src/components/landing/TryTheAi.tsx': ['samples'],
  'src/components/report/EvidenceStep.tsx': ['samples'],
  // Brings what an older version of the demo saved up to date.
  'src/store/community.ts': ['community'],
}

const filesIn = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? filesIn(join(folder, f.name)) : /\.tsx?$/.test(f.name) ? [join(folder, f.name).replaceAll('\\', '/')] : []))

/** What a file really loads from `src/data`. Types vanish when it is built, so they are free. */
const loads = (text: string) =>
  [...text.matchAll(/^import (?!type )((?:(?! from ')[^;])*) from '@\/data\/([^']+)'/gm)].filter(([, names]) => !/^\{( type [^,}]+,?)+ \}$/.test(names!)).map(([, , from]) => from!)

describe('the doors', () => {
  const files = filesIn('src').filter((f) => !f.startsWith('src/data/'))
  const found = files.flatMap((file) => loads(readFileSync(file, 'utf8')).map((from) => ({ file, from })))

  it('are the only way to the data, apart from the exceptions named here', () => {
    expect(found.length).toBeGreaterThan(20)
    expect(found.filter(({ file, from }) => ![...doors, ...facts, ...(allowed[file] ?? [])].includes(from)).map(({ file, from }) => `${file} loads ${from}`)).toEqual([])
  })
  it('have no exception that is no longer needed', () => {
    const used = (file: string, from: string) => found.some((f) => f.file === file && f.from === from)
    expect(Object.entries(allowed).flatMap(([file, list]) => list.filter((from) => !used(file, from)).map((from) => `${file}: ${from}`))).toEqual([])
  })
  it('leave no other way in, such as a relative path or a late import', () => {
    const late = files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/(?:import\('@\/data\/|from '(?:\.\.\/)+data\/)([^']+)'/g)].map((m) => `${file} loads ${m[1]}`))
    expect(late.sort()).toEqual([
      // The guide fetches what it will need before the network can go.
      'src/app/guide/rehearse.ts loads history',
      'src/app/guide/rehearse.ts loads modelRuns',
      // Karachi's roads, which are heavy, so they come when they are needed.
      'src/components/department/RoadNotice.tsx loads routing/beside',
      'src/components/landing/CityVeins.tsx loads routing/network',
    ])
  })
  it('keep the rules free of data, stores and screens', () => {
    const outside = filesIn('src/domain').flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/from '((?!\.\/)[^']+)'/g)].map((m) => `${file}: ${m[1]}`))
    expect(outside).toEqual([])
  })
})

/* ---------- Every change is sent, and undone when it is refused ---------- */

const memory = () => {
  const items = new Map<string, string>()
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k), clear: () => items.clear(), key: () => null, length: 0 }
}
beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal('localStorage', memory())
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const open = async () => {
  const [{ useCommunity }, { useSession }, { useDirectory }, { useOperations }, { useNotices }, { usePlatform }, { useToasts }, { cityData }, { auth }, admin] = await Promise.all([
    import('@/store/community'), import('@/store/session'), import('@/store/directory'), import('@/store/operations'), import('@/store/notices'), import('@/store/platform'), import('@/store/toast'), import('@/data/source'), import('@/data/auth'), import('@/store/admin'),
  ])
  await Promise.all([usePlatform.getState().load(), useDirectory.getState().load(), useCommunity.getState().load()])
  useSession.getState().signIn(DEMO_CITIZEN_ID)
  const me = () => useCommunity.getState().citizens.find((c) => c.id === DEMO_CITIZEN_ID)!
  const told = () => useToasts.getState().items.map((t) => t.title)
  return { community: useCommunity, session: useSession, ops: useOperations, notices: useNotices, platform: usePlatform, cityData, auth, admin, me, told }
}
const refuse = () => Promise.reject(new Error('offline'))
const settle = () => new Promise((r) => setTimeout(r, 0))

const notice: RoadSignal = { id: 'notice-KHI-2041', kind: 'road', hazard: 'works', until: 'Tonight', title: 'One lane', area: 'Nagan', at: [24.96, 67.06], path: [[24.96, 67.06], [24.961, 67.06]], note: '', updatedAt: 1, reportIds: ['KHI-2041'] }

describe('a change that used to stay in the browser', () => {
  it('profile: is sent, and only what it touched goes back', async () => {
    const { community, cityData, me, told } = await open()
    const send = vi.spyOn(cityData, 'saveProfile').mockImplementationOnce(refuse)
    const before = me()
    community.getState().updateCitizen(before.id, { bio: 'Refused' })
    community.getState().updateCitizen(before.id, { homeArea: 'Lyari' })
    expect(me()).toMatchObject({ bio: 'Refused', homeArea: 'Lyari' })
    await settle()
    expect(me()).toMatchObject({ bio: before.bio, homeArea: 'Lyari' })
    expect(send.mock.calls).toEqual([[before.id, { bio: 'Refused' }], [before.id, { homeArea: 'Lyari' }]])
    expect(told()).toEqual(['That did not save'])
  })
  it('read marks: only the ones that change are sent', async () => {
    const { community, cityData } = await open()
    const send = vi.spyOn(cityData, 'markRead').mockImplementationOnce(refuse)
    const mine = community.getState().notifications.filter((n) => n.recipientId === DEMO_CITIZEN_ID)
    const unread = mine.filter((n) => !n.read).map((n) => n.id)
    expect(unread.length).toBeGreaterThan(0)
    community.getState().setRead(mine.map((n) => n.id), true)
    expect(send).toHaveBeenCalledWith(unread, true)
    await settle()
    expect(community.getState().notifications.filter((n) => n.recipientId === DEMO_CITIZEN_ID)).toEqual(mine)
    community.getState().setRead(mine.filter((n) => n.read).map((n) => n.id), true)
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('a restored comment: is sent, and stays deleted when that is refused', async () => {
    const { community, cityData } = await open()
    const { id } = community.getState().comments[0]!
    const deleted = () => Boolean(community.getState().comments.find((c) => c.id === id)!.deleted)
    const send = vi.spyOn(cityData, 'restoreComment').mockImplementationOnce(refuse)
    community.getState().setCommentDeleted(id, true)
    community.getState().setCommentDeleted(id, false)
    expect([deleted(), send.mock.calls]).toEqual([false, [[id]]])
    await settle()
    expect(deleted()).toBe(true)
  })
  it('a new account: exists only once the server has made it', async () => {
    const { community, cityData } = await open()
    const count = community.getState().citizens.length
    vi.spyOn(cityData, 'createCitizen').mockImplementationOnce(refuse)
    await expect(community.getState().createCitizen('Sadia')).rejects.toThrow('offline')
    expect(community.getState().citizens).toHaveLength(count)
    const made = await community.getState().createCitizen('  Sadia ')
    expect(made).toMatchObject({ name: 'Sadia', onboarded: false, hideName: false })
    expect(community.getState().notifications.at(-1)).toMatchObject({ recipientId: made.id, title: 'Welcome to CityPulse AI' })
  })
  it('a road notice: comes back when taking it down is refused, and goes when putting it up is', async () => {
    const { notices, cityData, told } = await open()
    vi.spyOn(cityData, 'saveRoadNotice').mockImplementationOnce(refuse)
    vi.spyOn(cityData, 'removeRoadNotice').mockImplementationOnce(refuse)
    notices.getState().put(notice)
    expect(notices.getState().items).toEqual([notice])
    await settle()
    expect(notices.getState().items).toEqual([])
    notices.getState().put(notice)
    notices.getState().remove(notice.id)
    expect(notices.getState().items).toEqual([])
    await settle()
    expect(notices.getState().items).toEqual([notice])
    expect(told()).toEqual(['Drivers were not told', 'Drivers were not told'])
  })
  it('a desk that has read its alerts: is sent, and never complains', async () => {
    const { ops, cityData, told } = await open()
    const send = vi.spyOn(cityData, 'markDeskSeen').mockImplementationOnce(refuse)
    ops.getState().markSeen('kmc')
    await settle()
    expect(send).toHaveBeenCalledWith('kmc', ops.getState().seen.kmc)
    expect(told()).toEqual([])
  })
  it('a hidden name: is shown only after the look was written down', async () => {
    const { session, platform, admin, cityData, me } = await open()
    const log = () => platform.getState().audit.length
    const before = log()
    expect(await admin.notePrivateView(me())).toBeNull()
    session.getState().signInAdmin('demo-admin')
    vi.spyOn(cityData, 'notePrivateView').mockImplementationOnce(refuse)
    expect(await admin.notePrivateView(me())).toBeNull()
    expect(log()).toBe(before)
    expect(await admin.notePrivateView(me())).toBe(me().name)
    expect(log()).toBe(before + 1)
  })
  it('signing out: happens here at once, and says so when the session could not be ended', async () => {
    const { session, auth, told } = await open()
    vi.spyOn(auth, 'signOut').mockImplementationOnce(refuse)
    session.getState().signOut()
    expect(session.getState().accountId).toBeNull()
    await settle()
    expect(told()).toEqual(['You may still be signed in'])
  })
})

describe('a live build whose server does not answer', () => {
  it('fails in the open, and shows no invented data', async () => {
    vi.stubEnv('VITE_DATA_MODE', 'live')
    const asked: string[] = []
    vi.stubGlobal('fetch', async (path: string) => {
      asked.push(path)
      throw new TypeError('Failed to fetch')
    })
    const [{ cityData }, { auth, staffAuth, whoIsHere }, { askDraft }, { triageService }, { insightService }, { useCommunity }, { useDirectory }, { usePlatform }] = await Promise.all([import('@/data/source'), import('@/data/auth'), import('@/data/ai/readings/draft'), import('@/data/ai/triage'), import('@/data/ai/insights'), import('@/store/community'), import('@/store/directory'), import('@/store/platform')])
    const draft = { media: [], body: '', position: null, area: null, place: '' }
    for (const ask of [
      () => cityData.loadCommunity(), () => auth.requestCode('a@b.example'), () => staffAuth.requestCode('KWSC-1042'), () => whoIsHere(),
      () => askDraft(draft, []), () => triageService.analyse({ draft, categories: [], reports: [] }, { signal: new AbortController().signal, onStage: () => undefined }), () => insightService.read({} as never),
    ]) await expect(ask()).rejects.toThrow('Failed to fetch')
    expect(asked).toEqual(expect.arrayContaining(['/api/v1/reports?limit=100', '/api/v1/auth/codes', '/api/v1/auth/staff/codes', '/api/v1/auth/me']))
    await Promise.all([useCommunity.getState().load(), useDirectory.getState().load(), usePlatform.getState().load()])
    expect([useCommunity.getState().status, useDirectory.getState().status, usePlatform.getState().status]).toEqual(['error', 'error', 'error'])
    expect([useCommunity.getState().reports, useDirectory.getState().admins]).toEqual([[], []])
  })
  it('is only built when it is asked for by name', async () => {
    vi.stubEnv('VITE_DATA_MODE', 'Live')
    const { cityData } = await import('@/data/source')
    expect((await cityData.listAdmins()).length).toBe(2)
  })
})

/* ---------- Answers that take time ---------- */

describe('advice that does not come', () => {
  it('leaves the routes on show, and can be asked for again', async () => {
    vi.stubGlobal('window', { sessionStorage: memory() })
    const [{ useTrip }, { routeService }, { routeAnalyst }, { sampleTrips }] = await Promise.all([import('@/store/trip'), import('@/data/routing/service'), import('@/data/ai/routeAnalyst'), import('@/data/sampleTrips')])
    const { from, to } = sampleTrips[0]!
    const plan = { routes: [] } as never
    vi.spyOn(routeService, 'plan').mockResolvedValue(plan)
    const read = vi.spyOn(routeAnalyst, 'read').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ title: 'Go' } as never)
    useTrip.getState().change({ from, to })
    await useTrip.getState().replan({ signals: [], reports: [] })
    expect(useTrip.getState()).toMatchObject({ status: 'ready', plan, reading: null, unread: true })
    await useTrip.getState().readAgain()
    expect(useTrip.getState()).toMatchObject({ reading: { title: 'Go' }, unread: false })
    expect(read).toHaveBeenCalledTimes(2)
  })
})

describe('a reading', () => {
  const [first, second] = [Promise.resolve(1), Promise.resolve(2)]
  it('that is there at once is shown at once', () => {
    expect(readingOf(7, null)).toEqual({ status: 'ready', value: 7 })
  })
  it('keeps the last answer while the next is on its way, and when it fails', () => {
    expect(readingOf<number>(first, null)).toEqual({ status: 'reading', value: undefined })
    const done = { of: first, ok: true, value: 1 }
    expect(readingOf<number>(first, done)).toEqual({ status: 'ready', value: 1 })
    expect(readingOf<number>(second, done)).toEqual({ status: 'reading', value: 1 })
    expect(readingOf<number>(second, { of: second, ok: false, value: 1 })).toEqual({ status: 'error', value: 1 })
  })
})

/* ---------- Rules a server will share ---------- */

const report = { id: 'KHI-1', title: 'Open manhole', status: 'under_review', departmentId: 'kmc', authorId: 'a', severity: 'high', createdAt: 0, history: [] } as unknown as Report

describe('rules that lived in the stores', () => {
  it('only its author answers a repair, and only while it waits', () => {
    expect([mayAnswer({ ...report, status: 'resolved' }, 'a'), mayAnswer({ ...report, status: 'resolved' }, 'b'), mayAnswer({ ...report, status: 'resolved' }, null), mayAnswer(report, 'a')]).toEqual([true, false, false, false])
  })
  it('a department handles its own reports, and "under review" always means another one', () => {
    expect(mayHandle(report, 'kmc', { status: 'assigned' })).toBe(true)
    expect(mayHandle(report, 'kwsc', { status: 'assigned' })).toBe(false)
    expect(mayHandle(report, 'kmc', { status: 'resolved' })).toBe(false)
    expect(mayHandle(report, 'kmc', { status: 'under_review' })).toBe(false)
    expect(mayHandle(report, 'kmc', { status: 'under_review', passedTo: 'kmc' })).toBe(false)
    expect(mayHandle(report, 'kmc', { status: 'under_review', passedTo: 'kwsc' })).toBe(true)
    expect(mayHandle(report, 'kmc', { status: 'assigned', passedTo: 'kwsc' })).toBe(false)
    expect(mayHandle({ ...report, status: 'submitted', triage: { verdict: 'review' } as Report['triage'] }, 'kmc', { status: 'assigned' })).toBe(false)
  })
  it('a person reads what the AI is not sure enough about', () => {
    const sent = (verdict: 'clear' | 'blocked', confidence: number) => ({ triage: { verdict, confidence } as NonNullable<Report['triage']> })
    expect([askWhenUnsure(sent('clear', 0.5), 0.6).triage.verdict, askWhenUnsure(sent('clear', 0.6), 0.6).triage.verdict, askWhenUnsure(sent('blocked', 0.1), 0.6).triage.verdict]).toEqual(['review', 'clear', 'blocked'])
    expect(askWhenUnsure({}, 0.6)).toEqual({})
  })
  it('the words for a step depend on who reads them and what came before', () => {
    const nameOf = (id: string) => id.toUpperCase()
    expect(stepMessages(report, { status: 'resolved', note: 'Lid on.' }, nameOf)).toEqual({ author: { title: 'KMC says your report is fixed', body: 'Open manhole. Do you agree?' }, follower: { title: 'KMC says a report you follow is fixed', body: 'Open manhole. Lid on.' } })
    expect(stepMessages(report, { status: 'under_review', passedTo: 'ke' }, nameOf)!.author).toEqual({ title: 'Your report is now with KE', body: 'Open manhole.' })
    expect(stepMessages({ ...report, history: [{ id: 'x', status: 'assigned', at: 1, by: 'citizen' }] }, { status: 'assigned' }, nameOf)!.author.title).toBe('KMC is sending a crew back')
    expect(stepMessages(report, { status: 'under_review' }, nameOf)).toBeNull()
  })
})

describe('rules on a server', () => {
  it('take the targets and water limits as they are given, and leave the shared ones alone', () => {
    const now = 5 * 3_600_000
    expect([isLate(report, now), isLate(report, now, { low: 1, moderate: 1, high: 1, critical: 1 })]).toEqual([false, true])
    const strict = { ...modeRules, car: { ...modeRules.car, wadeCm: 10 } }
    expect([waterLevel(12, 'car'), waterLevel(12, 'car', strict)]).toEqual(['moderate', 'critical'])
    expect(conditionsOn({ roads: [] } as never, [], [], 0, strict).rules.car.wadeCm).toBe(10)
    expect(modeRules.car.wadeCm).toBe(30)
  })
  it('read the clock of Karachi, wherever the server stands', () => {
    const zone = 'Asia/Karachi'
    // Friday 25 December 2026, 01:00 in Karachi. It is still Thursday in UTC.
    const now = Date.UTC(2026, 11, 24, 20, 0)
    const at = (utc: number) => new Date(utc).toISOString()
    expect(at(nextDeparture({ days: [5], leaveAt: '07:30' }, now, zone)!)).toBe('2026-12-25T02:30:00.000Z')
    expect(at(nextDeparture({ days: [4], leaveAt: '07:30' }, now, zone)!)).toBe('2026-12-31T02:30:00.000Z')
    expect(visitSlots(now, zone).map((s) => [s.id, at(s.at)]).slice(2)).toEqual([['evening', '2026-12-25T13:00:00.000Z'], ['tomorrow', '2026-12-26T04:00:00.000Z']])
  })
  it('follow a place that changes its clocks', () => {
    // London goes to summer time on 28 March 2027, at 01:00.
    const now = Date.UTC(2027, 2, 27, 12)
    expect(new Date(nextDeparture({ days: [0], leaveAt: '07:30' }, now, 'Europe/London')!).toISOString()).toBe('2027-03-28T06:30:00.000Z')
  })
})
