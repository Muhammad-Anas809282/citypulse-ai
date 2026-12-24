import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CITIZEN_ID, seedCommunity, upgradeSnapshot } from '@/data/community'
import { categories } from '@/data/karachi'
import { simulatedEvent } from '@/data/lifecycle'
import { readReport } from '@/data/ai/triage'
import { samples } from '@/data/samples'
import { composeReport, draftKey, startChoices, type Choices } from '@/domain/reporting'
import type { CommunitySnapshot, Report } from '@/domain/types'
import { measure } from '@/lib/photo'

const memory = new Map<string, string>()
beforeEach(() => {
  vi.resetModules()
  memory.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
})
afterEach(() => vi.useRealTimers())

const setup = async () => {
  const [{ useCommunity }, { useSession }, { cityData }, { useDraft }, { mediaStorage }] = await Promise.all([import('@/store/community'), import('@/store/session'), import('@/data/source'), import('@/store/draft'), import('@/data/mediaStore')])
  await useCommunity.getState().load()
  useSession.getState().signIn(DEMO_CITIZEN_ID)
  return { store: useCommunity, session: useSession, cityData, draft: useDraft, mediaStorage }
}
const written = () => {
  const { media, body, area, place, position } = samples[0]!
  const draft = { media: [{ ...media, id: 'm1' }], body, area, place, position }
  const triage = readReport({ draft, categories, reports: [] })
  return composeReport(draft, startChoices(triage, categories) as Choices, triage, categories, DEMO_CITIZEN_ID, Date.now())
}

describe('sending a report', () => {
  it('numbers it, puts it in the feed and follows it', async () => {
    const { store } = await setup()
    const first = await store.getState().submitReport(written())
    const second = await store.getState().submitReport(written())
    expect([first.id, second.id]).toEqual(['KHI-2045', 'KHI-2046'])
    expect(store.getState().reports[0]!.id).toBe('KHI-2046')
    expect(store.getState().engagement[DEMO_CITIZEN_ID]!.followed).toContain('KHI-2045')
  })
  it('changes nothing when sending fails', async () => {
    const { store, cityData } = await setup()
    const before = store.getState().reports.length
    vi.spyOn(cityData, 'submitReport').mockRejectedValueOnce(new Error('offline'))
    await expect(store.getState().submitReport(written())).rejects.toThrow('offline')
    expect(store.getState().reports).toHaveLength(before)
  })
  it('is checked by the AI, then waits for the department while neighbours confirm it', async () => {
    const { store, cityData } = await setup()
    vi.useFakeTimers()
    const stop = cityData.subscribe(store.getState().receive)
    const sending = store.getState().submitReport(written())
    await vi.advanceTimersByTimeAsync(1000)
    const { id } = await sending
    const now = () => store.getState().reports.find((r) => r.id === id)!
    await vi.advanceTimersByTimeAsync(4100)
    expect(now().status).toBe('under_review')
    await vi.advanceTimersByTimeAsync(7000)
    // Only a person at the department may accept it.
    expect(now().status).toBe('under_review')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(now().confirmCount).toBe(3)
    stop()
  })
})

describe('the answer to a repair', () => {
  it('closes the report when the author agrees', async () => {
    const { store } = await setup()
    store.getState().answerResolution('KHI-2024', true)
    expect(store.getState().reports.find((r) => r.id === 'KHI-2024')).toMatchObject({ status: 'confirmed' })
  })
  it('sends it back with a reason, and waits for the department to decide', async () => {
    const { store, cityData } = await setup()
    vi.useFakeTimers()
    const stop = cityData.subscribe(store.getState().receive)
    store.getState().answerResolution('KHI-2024', false, 'The problem is still there.')
    const now = () => store.getState().reports.find((r) => r.id === 'KHI-2024')!
    expect(now().status).toBe('assigned')
    expect(now().history.at(-1)).toMatchObject({ by: 'citizen', note: 'The problem is still there.' })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(now().status).toBe('assigned')
    stop()
  })
  it('belongs to the author alone, and only once the work is done', async () => {
    const { store, session } = await setup()
    store.getState().answerResolution('KHI-2041', true)
    expect(store.getState().reports.find((r) => r.id === 'KHI-2041')!.status).toBe('in_progress')
    session.getState().signIn('bilal')
    store.getState().answerResolution('KHI-2024', true)
    expect(store.getState().reports.find((r) => r.id === 'KHI-2024')!.status).toBe('resolved')
  })
  it('is put back if the server refuses', async () => {
    const { store, cityData } = await setup()
    vi.spyOn(cityData, 'answerResolution').mockRejectedValueOnce(new Error('offline'))
    store.getState().answerResolution('KHI-2024', true)
    await vi.waitFor(() => expect(store.getState().reports.find((r) => r.id === 'KHI-2024')!.status).toBe('resolved'))
  })
})

describe('simulated updates', () => {
  it('never invents an after photo for a real one', () => {
    const report = { category: 'road', departmentId: 'kmc', media: [{ id: 'u', source: 'upload', kind: 'image', fileKey: 'k', alt: 'Photo' }] } as unknown as Report
    expect(simulatedEvent(report, 'resolved', 1).media).toBeUndefined()
  })
  it('names a moderator when the AI was unsure', () => {
    const report = { ...written(), triage: { ...written().triage!, verdict: 'review' as const } }
    expect(simulatedEvent(report, 'under_review', 1).by).toBe('moderator')
    expect(simulatedEvent(written(), 'under_review', 1).by).toBe('ai')
  })
})

describe('data saved before phase 3', () => {
  it('gains positions, timelines and the new demo report without losing anything', () => {
    const now = 1_800_000_000_000
    const fresh = seedCommunity(now)
    const old = {
      ...fresh,
      reports: fresh.reports.filter((r) => r.id !== 'KHI-2024').map(({ position: _p, history: _h, ...r }) => (r.id === 'KHI-2041' ? { ...r, confirmCount: 999 } : r)),
      comments: [...fresh.comments.filter((c) => c.reportId !== 'KHI-2024'), { id: 'mine', reportId: 'KHI-2041', authorId: DEMO_CITIZEN_ID, body: 'Still here', createdAt: now, helpfulCount: 0 }],
    } as unknown as CommunitySnapshot
    const next = upgradeSnapshot(old, now)
    expect(next.reports).toHaveLength(fresh.reports.length)
    expect(next.reports.every((r) => r.position && r.history.length)).toBe(true)
    expect(next.reports.find((r) => r.id === 'KHI-2041')!.confirmCount).toBe(999)
    expect(next.comments.some((c) => c.id === 'mine')).toBe(true)
  })
})

describe('the draft on this device', () => {
  const file = () => new Blob(['photo'], { type: 'image/jpeg' })

  it('fills only what is empty from a sample', async () => {
    const { draft } = await setup()
    draft.getState().update({ body: 'My own words about this problem' })
    draft.getState().useSample(samples[0]!)
    expect(draft.getState()).toMatchObject({ body: 'My own words about this problem', place: samples[0]!.place })
    draft.getState().useSample(samples[1]!)
    expect(draft.getState().media).toHaveLength(1)
    expect(draft.getState()).toMatchObject({ body: 'My own words about this problem', place: samples[1]!.place })
  })
  it('follows a guest who signs in, but never passes to another account', async () => {
    const { draft } = await setup()
    draft.getState().update({ body: 'Written before signing in' })
    draft.getState().claim('ayesha')
    expect(draft.getState().body).toBe('Written before signing in')
    draft.getState().claim('bilal')
    expect(draft.getState().body).toBe('')
  })
  it('deletes its files when discarded, and keeps them once sent', async () => {
    const { draft, mediaStorage } = await setup()
    const [gone, kept] = [await mediaStorage.save(file()), await mediaStorage.save(file())]
    draft.getState().addMedia([{ id: 'a', source: 'upload', kind: 'image', fileKey: gone, alt: 'A' }])
    draft.getState().discard()
    await vi.waitFor(async () => expect(await mediaStorage.read(gone)).toBeNull())
    draft.getState().addMedia([{ id: 'b', source: 'upload', kind: 'image', fileKey: kept, alt: 'B' }])
    draft.getState().complete()
    expect(draft.getState().media).toEqual([])
    expect(await mediaStorage.read(kept)).not.toBeNull()
  })
  it('remembers a finished check until something changes', async () => {
    const { draft } = await setup()
    draft.getState().useSample(samples[0]!)
    const triage = readReport({ draft: draft.getState(), categories, reports: [] })
    draft.getState().finishCheck(triage, draftKey(draft.getState()), categories)
    expect(draft.getState().checkedKey).toBe(draftKey(draft.getState()))
    draft.getState().update({ place: 'Somewhere else' })
    expect(draft.getState().checkedKey).not.toBe(draftKey(draft.getState()))
  })
})

describe('photo advice', () => {
  const image = (at: (x: number, y: number) => number) => {
    const pixels = new Uint8ClampedArray(64 * 64 * 4)
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) pixels.fill(at(x, y), (y * 64 + x) * 4, (y * 64 + x) * 4 + 4)
    return measure(pixels, 64, 64)
  }
  it('notices dark and blurred photos', () => {
    expect(image((x, y) => ((x >> 2) + (y >> 2)) % 2 ? 220 : 40)).toEqual({ dark: false, blurry: false })
    expect(image((x) => 100 + x)).toEqual({ dark: false, blurry: true })
    expect(image((x, y) => ((x >> 2) + (y >> 2)) % 2 ? 60 : 5).dark).toBe(true)
  })
})
