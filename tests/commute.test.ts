import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CITIZEN_ID } from '@/data/community'
import { needPlace, places } from '@/data/destinations'
import {
  alertDue, alertReason, avoidedBy, betterTime, checkCommute, commuteProblems, defaultAlerts, delayOf, findPlaces, formatMinutes, journeyStats, leaveInFor, minutesInto, newOnTheWay, nextDeparture, nextHazard, pointAt, slowestDay, tripProblem,
  type ActiveJourney, type Commute, type CommuteCheck, type Journey, type LeaveOption, type RoadReport, type RouteHazard, type RouteOption, type TripPlan,
} from '@/domain/commute'
import type { LatLng } from '@/domain/geo'

const [home, work] = [needPlace('area-gulshan-e-iqbal'), needPlace('szabist')]
const hazard = (more: Partial<RouteHazard> = {}): RouteHazard => ({ id: 'h', kind: 'water', level: 'moderate', title: 'Nagan Chowrangi and the flyover ramp', at: [24.9, 67], atMinute: 10, adds: 3, depthCm: 14, blocks: false, ...more })
const route = (more: Partial<RouteOption> = {}): RouteOption => {
  const path: LatLng[] = [[24.9, 67], [24.9, 67.02]]
  return { id: 'main', by: 'car', path, km: 2, minutes: 20, usualMinutes: 18, via: ['Main Road'], stretches: [{ path, km: 2, minutes: 20, level: null }], hazards: [], steps: [], passable: true, tags: ['recommended', 'usual'], ...more }
}
const plan = (routes: RouteOption[], more: Partial<TripPlan> = {}): TripPlan => ({ trip: { from: home, to: work, by: 'car', leaveIn: 0 }, routes, usualMinutes: 18, leave: [], modes: {}, madeAt: 0, ...more })
/** A Thursday. */
const at = (hour: number, minute = 0, day = 24) => new Date(2026, 11, day, hour, minute).getTime()
const commute = (more: Partial<Commute> = {}): Commute => ({ id: 'c1', ownerId: DEMO_CITIZEN_ID, name: 'Office', kind: 'work', from: home, to: work, by: 'car', days: [1, 2, 3, 4, 5], leaveAt: '08:15', alerts: defaultAlerts, createdAt: 0, ...more })
const journey = (more: Partial<Journey> = {}): Journey => ({ id: crypto.randomUUID(), ownerId: DEMO_CITIZEN_ID, from: home, to: work, by: 'car', startedAt: at(8), minutes: 30, expected: 30, usualWay: 30, km: 5, via: [], avoided: [], ...more })

describe('places', () => {
  it('finds them however people spell them', () => {
    expect(findPlaces('gulshan e iqbal', places)[0]!.name).toBe('Gulshan-e-Iqbal')
    expect(findPlaces('ku', places)[0]!.name).toBe('University of Karachi')
    expect(findPlaces('AIRPORT', places)[0]!.name).toBe('Jinnah International Airport')
    expect(findPlaces('zzz', places)).toEqual([])
    expect(findPlaces('   ', places)).toEqual([])
  })
  it('gives every place its own id', () => expect(new Set(places.map((p) => p.id)).size).toBe(places.length))
  it('says what a trip still needs', () => {
    expect([tripProblem(null, work, 0), tripProblem(home, null, 0), tripProblem(home, home, 20), tripProblem(home, work, 9000)]).toEqual(['from', 'to', 'same', null])
  })
})

describe('minutes', () => {
  it('reads like people say it', () => expect([0.2, 18.4, 60, 65].map(formatMinutes)).toEqual(['1 min', '18 min', '1 h', '1 h 5 min']))
  it('counts delay from the figures on screen', () => expect([delayOf({ minutes: 24.6 }, 18.4), delayOf({ minutes: 10 }, 18)]).toEqual([7, 0]))
  it('suggests another time only when it is clearly better', () => {
    const leave = (now: number, later: number, passable = true): LeaveOption[] => [{ hours: 0, minutes: now, passable, level: null, because: null }, { hours: 2, minutes: later, passable: true, level: null, because: null }]
    expect(betterTime(leave(40, 37), 0)).toBeNull()
    expect(betterTime(leave(40, 30), 0)?.hours).toBe(2)
    expect(betterTime(leave(40, 60, false), 0)?.hours).toBe(2)
  })
})

describe('saved commutes', () => {
  it('needs a name, a day and a real time', () => {
    expect(Object.keys(commuteProblems({ name: ' ', days: [], leaveAt: '25:00' }))).toEqual(['name', 'days', 'leaveAt'])
    expect(commuteProblems({ name: 'x'.repeat(31), days: [1], leaveAt: '08:00' })).toHaveProperty('name')
    expect(commuteProblems({ name: 'Office', days: [1], leaveAt: '08:00' })).toEqual({})
  })
  it('knows when it next sets off', () => {
    expect(nextDeparture(commute(), at(7))).toBe(at(8, 15))
    expect(nextDeparture(commute(), at(8, 15))).toBe(at(8, 15, 25))
    expect(nextDeparture(commute(), at(9, 0, 25))).toBe(at(8, 15, 28))
    expect(nextDeparture(commute({ days: [4] }), at(9))).toBe(at(8, 15, 31))
    expect(nextDeparture(commute({ days: [] }), at(9))).toBeNull()
  })
  it('uses the forecast only when it leaves within three hours', () => {
    expect([leaveInFor(commute(), at(8)), leaveInFor(commute(), at(6)), leaveInFor(commute(), at(1))]).toEqual([0, 2, 0])
  })
  it('offers another way only when it is worth switching', () => {
    const other = (minutes: number) => route({ id: 'other', minutes, via: ['North Road'], tags: ['recommended'] })
    const usual = route({ tags: ['usual'], minutes: 20 })
    expect(checkCommute('c1', plan([other(18), usual]))!.better).toBeNull()
    expect(checkCommute('c1', plan([other(14), usual]))!.better?.id).toBe('other')
    expect(checkCommute('c1', plan([other(30), route({ tags: ['usual'], passable: false, hazards: [hazard({ blocks: true, level: 'critical' })] })]))).toMatchObject({ level: 'critical', better: { id: 'other' } })
    expect(checkCommute('c1', plan([]))).toBeNull()
  })
})

describe('alerts', () => {
  const check = (r: RouteOption, usualMinutes = 18) => checkCommute('c1', plan([r], { usualMinutes })) as CommuteCheck
  it('gives the strongest reason first', () => {
    const wet = hazard()
    expect(alertReason(commute(), check(route({ passable: false, hazards: [hazard({ blocks: true })] })))).toBe('blocked')
    expect(alertReason(commute(), check(route({ hazards: [wet], minutes: 60 })))).toBe('water')
    expect(alertReason(commute(), check(route({ minutes: 60 })))).toBe('delay')
    expect(alertReason(commute(), check(route({ hazards: [hazard({ kind: 'report', reportId: 'KHI-1' })] })))).toBe('report')
    expect(alertReason(commute(), check(route()))).toBeNull()
  })
  it('listens to what each person asked for', () => {
    const slow = check(route({ minutes: 34 }))
    expect(alertReason(commute({ alerts: { ...defaultAlerts, delay: 20 } }), slow)).toBeNull()
    expect(alertReason(commute({ alerts: { ...defaultAlerts, water: false } }), check(route({ hazards: [hazard()] })))).toBeNull()
    expect(alertReason(commute({ alerts: { ...defaultAlerts, on: false } }), check(route({ passable: false })))).toBeNull()
  })
  it('goes out once, in the half hour before leaving', () => {
    expect(alertDue(commute(), undefined, at(7, 30))).toBe(false)
    expect(alertDue(commute(), undefined, at(7, 50))).toBe(true)
    expect(alertDue(commute(), at(7, 50), at(8))).toBe(false)
    expect(alertDue(commute(), at(7, 50), at(7, 50, 25))).toBe(true)
    expect(alertDue(commute({ alerts: { ...defaultAlerts, on: false } }), undefined, at(7, 50))).toBe(false)
  })
})

describe('journeys', () => {
  it('adds up time saved and trips that went to plan', () => {
    expect(journeyStats([journey({ minutes: 30, usualWay: 45, avoided: ['Water'] }), journey({ minutes: 40, expected: 30 })])).toEqual({ trips: 2, km: 10, saved: 15, avoided: 1, onTime: 0.5 })
    expect(journeyStats([])).toMatchObject({ trips: 0, onTime: 0 })
  })
  it('spots a slow weekday only with enough trips', () => {
    const week = (minutes: number, days: number[]) => days.map((d) => journey({ minutes, startedAt: at(8, 0, d) }))
    expect(slowestDay([...week(30, [7, 8, 14, 15]), ...week(38, [9, 16])])).toEqual({ day: 3, extra: 8 })
    expect(slowestDay(week(30, [7, 8, 9]))).toBeNull()
  })
  it('follows someone along the way', () => {
    const r = route({ hazards: [hazard({ id: 'a', atMinute: 5 }), hazard({ id: 'b', atMinute: 12 })] })
    expect(minutesInto({ startedAt: at(8), skipped: 4 }, at(8, 6))).toBe(10)
    expect(nextHazard(r, 6)).toMatchObject({ hazard: { id: 'b' }, inMinutes: 6 })
    expect(nextHazard(r, 13)).toBeNull()
    expect(pointAt(r, 10)[1]).toBeCloseTo(67.01)
    expect(pointAt(r, 999)).toEqual([24.9, 67.02])
  })
  it('notices new trouble on the route, and nothing else', () => {
    const news = (more: Partial<RoadReport & { createdAt: number }>) => ({ id: 'KHI-9', title: 'Water', category: 'flooding', severity: 'high', status: 'submitted', position: [24.9, 67.01], createdAt: at(9), ...more }) as RoadReport & { createdAt: number }
    const found = newOnTheWay({ route: route(), startedAt: at(8) }, [news({ id: 'new' }), news({ id: 'old', createdAt: at(7) }), news({ id: 'far', position: [24.92, 67.01] }), news({ id: 'bin', category: 'waste' as RoadReport['category'] })])
    expect(found.map((r) => r.id)).toEqual(['new'])
  })
  it('lists what a better way goes around', () => {
    expect(avoidedBy(route(), route({ hazards: [hazard({ id: 'a', title: 'Deep water' }), hazard({ id: 'b', kind: 'traffic', title: 'Queue' })] }))).toEqual(['Deep water'])
  })
})

/* ---------- Stores ---------- */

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
  vi.doUnmock('@/data/routing/service')
  vi.unstubAllGlobals()
})

const openTravel = async () => {
  const [{ useTravel }, { cityData }] = await Promise.all([import('@/store/travel'), import('@/data/source')])
  await useTravel.getState().load()
  return { travel: useTravel, cityData }
}
const under = (): ActiveJourney => ({ ownerId: DEMO_CITIZEN_ID, trip: { from: home, to: work, by: 'car', leaveIn: 0 }, route: route(), usualWay: 31.6, avoided: ['Deep water'], startedAt: at(8), skipped: 0 })

describe('keeping commutes and journeys', () => {
  it('saves, edits, removes and puts back in the same place', async () => {
    const { travel } = await openTravel()
    const ids = () => travel.getState().commutes.map((c) => c.id)
    travel.getState().saveCommute(commute())
    travel.getState().saveCommute(commute({ name: 'New office' }))
    expect(travel.getState().commutes.filter((c) => c.id === 'c1').map((c) => c.name)).toEqual(['New office'])
    const before = ids()
    const undo = travel.getState().removeCommute(before[1]!)
    expect(ids()).not.toContain(before[1])
    undo()
    undo()
    expect(ids()).toEqual(before)
  })
  it('takes a change back when the server refuses it', async () => {
    const { travel, cityData } = await openTravel()
    vi.spyOn(cityData, 'saveCommute').mockRejectedValueOnce(new Error('offline'))
    travel.getState().saveCommute(commute())
    expect(travel.getState().commutes.some((c) => c.id === 'c1')).toBe(true)
    await vi.waitFor(() => expect(travel.getState().commutes.some((c) => c.id === 'c1')).toBe(false))
  })
  it('turns a finished trip into history, and a stopped one into nothing', async () => {
    const { travel } = await openTravel()
    const count = travel.getState().journeys.length
    travel.getState().startJourney(under())
    travel.getState().skip(5)
    expect(travel.getState().active?.skipped).toBe(5)
    expect(travel.getState().finishJourney(24)).toMatchObject({ minutes: 24, expected: 20, usualWay: 32, avoided: ['Deep water'] })
    expect(travel.getState()).toMatchObject({ active: null })
    expect(travel.getState().journeys).toHaveLength(count + 1)
    travel.getState().startJourney(under())
    travel.getState().cancelJourney()
    expect(travel.getState().finishJourney(10)).toBeNull()
    expect(travel.getState().journeys).toHaveLength(count + 1)
  })
  it('clears one person’s history only, and can undo it', async () => {
    const { travel } = await openTravel()
    const before = travel.getState().journeys.map((j) => j.id)
    travel.setState((s) => ({ journeys: [...s.journeys, journey({ id: 'someone-else', ownerId: 'x', startedAt: 1 })] }))
    const undo = travel.getState().clearHistory(DEMO_CITIZEN_ID)
    expect(travel.getState().journeys.map((j) => j.id)).toEqual(['someone-else'])
    undo()
    expect(travel.getState().journeys.map((j) => j.id)).toEqual([...before, 'someone-else'])
  })
  it('remembers recent places, but never where someone is standing', async () => {
    const { travel } = await openTravel()
    for (const p of [home, work, home, { ...work, id: 'me', kind: 'me' as const }]) travel.getState().remember(p)
    expect(travel.getState().recents.map((p) => p.id)).toEqual([home.id, work.id])
  })
})

describe('planning a trip', () => {
  const open = async (answers: ((trip: TripPlan['trip']) => Promise<TripPlan>)) => {
    vi.doMock('@/data/routing/service', () => ({ routeService: { plan: answers } }))
    return (await import('@/store/trip')).useTrip
  }
  const city = { signals: [], reports: [] }
  it('waits for both ends', async () => {
    const ask = vi.fn(async () => plan([route()]))
    const trip = await open(ask)
    trip.getState().change({ from: home })
    await trip.getState().replan(city)
    expect(ask).not.toHaveBeenCalled()
    trip.getState().change({ to: work })
    await trip.getState().replan(city)
    expect(trip.getState()).toMatchObject({ status: 'ready', reading: { title: expect.any(String) } })
  })
  it('ignores an answer to a question nobody is asking any more', async () => {
    const waiting: ((p: TripPlan) => void)[] = []
    const trip = await open(() => new Promise((done) => waiting.push(done)))
    trip.getState().change({ from: home, to: work })
    const first = trip.getState().replan(city)
    trip.getState().change({ by: 'bus' })
    const second = trip.getState().replan(city)
    waiting[1]!(plan([route({ id: 'bus' })]))
    waiting[0]!(plan([route({ id: 'car' })]))
    await Promise.all([first, second])
    expect(trip.getState().plan!.routes[0]!.id).toBe('bus')
  })
  it('drops the old answer when an end moves, and says when planning fails', async () => {
    let fail = false
    const trip = await open(async () => { if (fail) throw new Error('stopped'); return plan([route()]) })
    trip.getState().openCommute(commute(), 2)
    expect(trip.getState()).toMatchObject({ commuteId: 'c1', leaveIn: 2 })
    await trip.getState().replan(city)
    trip.getState().swap()
    expect(trip.getState()).toMatchObject({ from: { id: work.id }, to: { id: home.id }, plan: null, commuteId: null })
    fail = true
    await trip.getState().replan(city)
    expect(trip.getState().status).toBe('error')
  })
})

describe('watching commutes', () => {
  it('sends one alert before leaving, and does not repeat it', async () => {
    const flooded = plan([route({ id: 'other', via: ['North Road'], tags: ['recommended'] }), route({ tags: ['usual'], passable: false, hazards: [hazard({ blocks: true, level: 'critical', depthCm: 40 })] })])
    const ask = vi.fn(async () => flooded)
    vi.doMock('@/data/routing/service', () => ({ routeService: { plan: ask } }))
    const [{ useCommunity }, { useSession }, { useTravel }, { useCity }, { watchCommutes }] = await Promise.all([import('@/store/community'), import('@/store/session'), import('@/store/travel'), import('@/store/city'), import('@/app/commuteWatch')])
    await Promise.all([useCommunity.getState().load(), useTravel.getState().load(), useCity.getState().load()])
    vi.useFakeTimers({ now: at(7, 40) })
    useSession.getState().signIn(DEMO_CITIZEN_ID)
    useTravel.setState({ commutes: [commute()], alertedAt: {} })
    const sent = () => useCommunity.getState().notifications.filter((n) => n.commuteId === 'c1')
    const stop = watchCommutes()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ask).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(8 * 60_000)
    expect(sent()).toHaveLength(1)
    expect(sent()[0]).toMatchObject({ kind: 'commute', read: false, title: 'Office: your usual way is under water', body: expect.stringContaining('Go by North Road instead') })
    await vi.advanceTimersByTimeAsync(20 * 60_000)
    expect(sent()).toHaveLength(1)
    stop()
  })
})
