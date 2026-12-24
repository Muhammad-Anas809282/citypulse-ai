import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { story, storyParts } from '@/config/story'
import { readReport } from '@/data/ai/triage'
import { seedTravel } from '@/data/commutes'
import { DEMO_CITIZEN_ID, seedCommunity } from '@/data/community'
import { categories, personas } from '@/data/karachi'
import { afterPhoto, usualNotes } from '@/data/lifecycle'
import { admins } from '@/data/platform'
import { busLines } from '@/data/routing/lines'
import { openRoads } from '@/data/routing/network'
import { seedSignals } from '@/data/signals'
import { officials } from '@/data/staff'
import { cast, storyCommuteId, storyReport } from '@/data/story'
import { activeSignals } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { composeReport, startChoices, type Choices } from '@/domain/reporting'
import { createPlanner } from '@/domain/routing'
import { clockText, isDone, secondsLeft, storyFigures, storyOrder, type StoryFacts, type StoryStepId } from '@/domain/story'
import { openLines } from '@/domain/transit'

const { photo, ...words } = storyReport
const draft = { ...words, placeAt: words.position, media: [{ ...photo, id: 'story' }] }
const empty: StoryFacts = { citizenId: null, desk: null, draft: { media: [], body: '', position: null, area: null, place: '' }, triage: null, report: null, order: null, notifications: [], plan: null, similarId: null, figures: {} }

describe('the script', () => {
  it('has the fifteen steps of the brief, in order, in three minutes', () => {
    expect(story.map((s) => s.id)).toEqual([...storyOrder])
    expect(story).toHaveLength(15)
    expect(story.reduce((n, s) => n + s.seconds, 0)).toBe(180)
  })
  it('gives enough time to read each step, at four words a second', () => {
    for (const s of story) expect(`${s.title} ${s.says}`.split(/\s+/).length / 4, s.id).toBeLessThanOrEqual(s.seconds)
  })
  it('names the people who really play them', () => {
    expect(storyParts.citizen.name).toBe(personas.citizen.name)
    expect(storyParts.official.name).toBe(officials.find((o) => o.id === cast.official)!.name)
    expect(storyParts.admin.name).toBe(admins.find((a) => a.id === cast.admin)!.name)
  })
  it('counts down', () => {
    expect([secondsLeft(story, 0), secondsLeft(story, 0, 4), secondsLeft(story, 0, 99), secondsLeft(story, 14, 10)]).toEqual([180, 176, 170, 0])
    expect([0, 9, 95, 180].map(clockText)).toEqual(['0:00', '0:09', '1:35', '3:00'])
  })
})

describe('what the words promise', () => {
  const now = Date.now()
  const { reports, engagement } = seedCommunity(now)
  const triage = readReport({ draft, categories, reports })
  it('is what the AI says: a clear, critical road problem for KMC', () => {
    expect(triage.moderation.verdict).toBe('clear')
    expect(triage.moderation.checks.every((c) => c.ok)).toBe(true)
    expect([triage.category?.value, triage.severity.value, triage.department.value]).toEqual(['road', 'critical', 'kmc'])
    expect(triage.severity.reasons).toEqual(expect.arrayContaining(['There has been a near miss', 'Children pass here', 'Hard to see after dark']))
    // Below this an administrator's rules would hold it back for a person.
    expect(triage.category!.confidence).toBeGreaterThan(0.85)
  })
  it('has another open manhole less than 400 metres away', () => {
    expect(triage.duplicates).toHaveLength(1)
    const [match] = triage.duplicates
    expect(match!.likely).toBe(true)
    expect(match!.metres).toBeLessThan(400)
    expect(reports.find((r) => r.id === match!.reportId)!.title).toMatch(/open manhole/i)
    expect(engagement[DEMO_CITIZEN_ID]!.confirmed).toContain(match!.reportId)
  })
  it('changes the walk to school, for a few minutes more', () => {
    const network = openRoads()
    const planner = createPlanner(network, openLines(network, busLines))
    const { from, to, by } = seedTravel(now).commutes.find((c) => c.id === storyCommuteId)!
    const signals = activeSignals(seedSignals(now), reports)
    const open = reports.filter(isOpen)
    const ways = (extra: typeof open) => {
      planner.setCity({ signals, reports: [...open, ...extra] })
      return planner.plan({ from, to, by, leaveIn: 0 }, now).routes
    }
    const best = (list: ReturnType<typeof ways>) => list.find((r) => r.tags.includes('recommended'))!
    const before = best(ways([]))
    const report = { ...open[0]!, id: 'KHI-STORY', category: 'road' as const, severity: 'critical' as const, status: 'under_review' as const, position: words.position }
    const after = ways([report])
    expect(before.tags).toContain('usual')
    expect(best(after).tags).not.toContain('usual')
    expect(best(after).hazards.some((h) => h.reportId === report.id)).toBe(false)
    expect(after.find((r) => r.tags.includes('usual'))!.hazards.some((h) => h.reportId === report.id)).toBe(true)
    expect(best(after).minutes - before.minutes).toBeGreaterThan(1)
    expect(best(after).minutes - before.minutes).toBeLessThan(8)
  }, 30_000)
})

/* ---------- The whole story, through the real stores ---------- */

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

describe('the story, step by step', () => {
  it('makes every result true in turn, moves the city, and starts over clean', async () => {
    const [{ useCommunity }, { useSession }, { useDirectory }, { useOperations }, { useCity }, { cityData }, { resetDemo }] = await Promise.all([import('@/store/community'), import('@/store/session'), import('@/store/directory'), import('@/store/operations'), import('@/store/city'), import('@/data/source'), import('@/app/demo')])
    await Promise.all([useDirectory.getState().load(), useCity.getState().load()])
    await resetDemo()
    const [community, session, ops] = [useCommunity.getState, useSession.getState, useOperations.getState]
    const stops = [cityData.subscribe(community().receive), cityData.subscribe(ops().receive)]
    vi.useFakeTimers()

    const facts: StoryFacts = { ...empty }
    const look = () => {
      facts.report = community().reports.find((r) => r.id === 'KHI-2045') ?? null
      facts.order = facts.report ? (ops().orders[facts.report.id] ?? null) : null
      facts.notifications = community().notifications.filter((n) => n.recipientId === cast.citizen)
      return facts
    }
    const figures = () => { const { signals, districts } = useCity.getState(); return storyFigures(community().reports, signals, districts, words.position, Date.now()) }
    const seen: StoryStepId[] = []
    /** Not true before, true after. */
    const step = async (id: StoryStepId, act: () => unknown, already = false) => {
      expect(isDone(id, look()), `${id} before`).toBe(already)
      await act()
      expect(isDone(id, look()), `${id} after`).toBe(true)
      seen.push(id)
    }

    const before = figures()
    await step('discover', () => { facts.citizenId = session().accountId })
    expect(facts.citizenId).toBe(DEMO_CITIZEN_ID)
    await step('evidence', () => { facts.draft = draft })
    await step('moderate', () => { facts.triage = readReport({ draft, categories, reports: community().reports }) })
    // The AI answers everything at once. The guide shows it part by part.
    await step('classify', () => undefined, true)
    await step('duplicates', () => { facts.similarId = facts.triage!.duplicates[0]!.reportId }, true)
    await step('assign', async () => {
      const sending = community().submitReport(composeReport(draft, startChoices(facts.triage!, categories) as Choices, facts.triage!, categories, DEMO_CITIZEN_ID, Date.now()))
      await vi.advanceTimersByTimeAsync(1000)
      expect((await sending).departmentId).toBe('kmc')
      facts.triage = null
      facts.draft = empty.draft
    })
    const open = figures()
    await step('feed', () => undefined, true)
    await step('map', () => undefined, true)
    await step('commute', () => { facts.plan = { routes: [{ hazards: [{ reportId: 'KHI-2045' }] }] } as StoryFacts['plan'] })
    await step('receive', async () => {
      session().signInStaff(cast.official)
      facts.desk = 'kmc'
      await vi.advanceTimersByTimeAsync(4100)
    })
    await step('officer', () => ops().accept('KHI-2045', usualNotes.road.assigned, { officerId: 'kmc-ghulam', plannedFor: Date.now(), instructions: 'Bring a barrier.' }))
    await step('proof', () => {
      ops().start('KHI-2045', usualNotes.road.in_progress)
      expect(ops().finish('KHI-2045', usualNotes.road.resolved, afterPhoto(look().report!.media, 'proof')!)).toBe(true)
    })
    await step('notify', () => vi.advanceTimersByTimeAsync(400))
    await step('confirm', () => { session().signIn(cast.citizen); community().answerResolution('KHI-2045', true) })
    await step('figures', () => { session().signInAdmin(cast.admin); facts.figures = { before, open, after: figures() } })
    expect(seen).toEqual([...storyOrder])

    const { after } = facts.figures
    expect(open.open).toBe(before.open + 1)
    expect(after!.open).toBe(before.open)
    expect(after!.agreed).toBe(before.agreed + 1)
    expect(open.score).toBeLessThan(before.score)
    expect(after!.score).toBeGreaterThan(open.score)
    expect(open.district).toBeLessThan(before.district)
    expect(after!.district).toBeGreaterThan(before.district)

    vi.useRealTimers()
    await resetDemo()
    expect(figures()).toEqual(before)
    expect(look().report).toBeNull()
    expect([session().role, session().accountId, session().officialId, session().adminId]).toEqual(['citizen', DEMO_CITIZEN_ID, null, null])
    stops.forEach((stop) => stop())
  }, 30_000)
})
