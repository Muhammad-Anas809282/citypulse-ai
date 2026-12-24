import { beforeAll, describe, expect, it } from 'vitest'
import { readRoute } from '@/data/ai/routeAnalyst'
import { commuteAlert } from '@/data/commuteAlerts'
import { seedTravel } from '@/data/commutes'
import { seedCommunity } from '@/data/community'
import { needPlace, placeAt, places } from '@/data/destinations'
import { busLines } from '@/data/routing/lines'
import { openRoads } from '@/data/routing/network'
import { seedSignals } from '@/data/signals'
import { activeSignals, type FloodSignal, type TrafficSignal } from '@/domain/city'
import { checkCommute, deepest, travelModes, type Place, type RoadReport, type TravelMode, type Trip } from '@/domain/commute'
import { conditionsOn, readingAt, signalAt, waterLevel } from '@/domain/conditions'
import type { LatLng } from '@/domain/geo'
import { buildNetwork, type Road } from '@/domain/network'
import { createPlanner, type Planner } from '@/domain/routing'
import { openLines } from '@/domain/transit'

const NOW = new Date(2026, 11, 24, 14, 0).getTime()

/* ---------- A town with two ways across ---------- */

const [west, east, northWest, northEast]: LatLng[] = [[24.9, 67], [24.9, 67.02], [24.91, 67], [24.91, 67.02]]
const road = (from: number, to: number, name: string, more: Partial<Road> = {}): Road => {
  const nodes = [west!, east!, northWest!, northEast!]
  const [a, b] = [nodes[from]!, nodes[to]!]
  const km = Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 100.9)
  return { from, to, path: [a, b], km, cls: 'primary', name, both: true, high: false, carsOnly: false, ...more }
}
/** Main Road runs straight from west to east. The other way goes round by the north, about twice as far. */
const town = (main: Partial<Road> = {}) => buildNetwork([west!, east!, northWest!, northEast!], [road(0, 1, 'Main Road', main), road(0, 2, 'West Street'), road(2, 3, 'North Road'), road(3, 1, 'East Street')])
const spot = (id: string, position: LatLng): Place => ({ id, name: id, area: 'Town', position, kind: 'pin' })
const across = (by: TravelMode, leaveIn: Trip['leaveIn'] = 0): Trip => ({ from: spot('west', west!), to: spot('east', east!), by, leaveIn })

const base = { title: 'Low bridge', area: 'Town', at: [24.9, 67.01] as LatLng, note: '', updatedAt: NOW, reportIds: [] }
const flood = (now: number, soon = now): FloodSignal => ({ ...base, id: 'flood', kind: 'flood', ring: [[24.896, 67.006], [24.896, 67.014], [24.904, 67.014], [24.904, 67.006]], depthCm: { now, soon } })
const queue = (now: number): TrafficSignal => ({ ...base, id: 'queue', title: 'Main Road, both sides', kind: 'traffic', path: [west!, east!], usualKmh: 30, speedKmh: { now, soon: now }, km: 2 })
const report = (more: Partial<RoadReport> = {}): RoadReport => ({ id: 'KHI-1', title: 'Deep hole on Main Road', category: 'road', severity: 'high', status: 'submitted', position: [24.9, 67.01], ...more })

const planIn = (network = town(), signals: Parameters<Planner['setCity']>[0]['signals'] = [], reports: RoadReport[] = []) => {
  const planner = createPlanner(network, [])
  planner.setCity({ signals, reports })
  return (trip: Trip) => planner.plan(trip, NOW)
}
const usualOf = (plan: ReturnType<ReturnType<typeof planIn>>) => plan.routes.find((r) => r.tags.includes('usual'))!

describe('finding a way', () => {
  it('takes the short road on a dry day and says so', () => {
    const plan = planIn()(across('car'))
    expect(plan.routes[0]!.tags).toEqual(expect.arrayContaining(['recommended', 'usual']))
    expect(plan.routes[0]!.via).toEqual(['Main Road'])
    expect(plan.routes[0]!.minutes).toBeCloseTo(plan.usualMinutes)
    expect(readRoute(plan).title).toBe('The usual way is clear')
  })
  it('goes round water that is too deep, and still shows the usual way with the reason', () => {
    const plan = planIn(town(), [flood(60)])(across('car'))
    expect(plan.routes[0]!.via).not.toContain('Main Road')
    expect(plan.routes[0]!.passable).toBe(true)
    expect(usualOf(plan).passable).toBe(false)
    expect(usualOf(plan).hazards[0]).toMatchObject({ id: 'flood', kind: 'water', blocks: true })
    expect(readRoute(plan).body).toMatch(/^The usual way is under about \d+ cm of water at Low bridge\. This way avoids it/)
  })
  it('knows that the same water stops a motorbike and not a bus-sized wheel', () => {
    expect([waterLevel(25, 'motorbike'), waterLevel(25, 'car'), waterLevel(25, 'bus')]).toEqual(['critical', 'high', 'moderate'])
  })
  it('keeps to the bridge when the water is under it', () => {
    const plan = planIn(town({ high: true }), [flood(60)])({ ...across('car'), from: spot('w', [24.9002, 66.9999]), to: spot('e', [24.9002, 67.0201]) })
    expect(plan.routes[0]!.via).toContain('Main Road')
    expect(plan.routes[0]!.hazards).toEqual([])
  })
  it('respects one-way roads, except on foot', () => {
    const plan = planIn(town({ both: false }))
    const back = (by: TravelMode): Trip => ({ ...across(by), from: spot('east', east!), to: spot('west', west!) })
    expect(plan(back('car')).routes[0]!.via).not.toContain('Main Road')
    expect(plan(back('walk')).routes[0]!.via).toContain('Main Road')
  })
  it('keeps motorbikes, rickshaws and walkers off roads for cars only', () => {
    const plan = planIn(town({ carsOnly: true }))
    expect(plan(across('car')).routes[0]!.via).toContain('Main Road')
    for (const by of ['motorbike', 'rickshaw', 'walk'] as const) expect(plan(across(by)).routes.every((r) => !r.via.includes('Main Road'))).toBe(true)
  })
  it('lets a motorbike slip past a queue that holds up a car, and a walker ignore it', () => {
    const plan = planIn(town(), [queue(10)])
    const lost = (by: TravelMode) => { const r = usualOf(plan(across(by))); return r.minutes / r.usualMinutes }
    expect(lost('car')).toBeGreaterThan(lost('motorbike'))
    expect(lost('motorbike')).toBeGreaterThan(1.2)
    expect(lost('walk')).toBeCloseTo(1)
  })
  it('counts an open report on the road, but not a closed one or one the city already reads', () => {
    const hazards = (r: RoadReport, signals = [flood(0)]) => usualOf(planIn(town(), signals, [r])(across('car'))).hazards.map((h) => h.id)
    expect(hazards(report())).toEqual(['KHI-1'])
    expect(hazards(report({ status: 'resolved' }))).toEqual([])
    expect(hazards(report({ position: [24.905, 67.01] }))).toEqual([])
    expect(hazards(report(), [{ ...flood(12), reportIds: ['KHI-1'] }])).toEqual(['flood'])
  })
  it('drives around a road a department has shut, but lets people walk through', () => {
    const shut = { ...base, id: 'notice', title: 'Main Road, closed for repairs', kind: 'road' as const, path: [west!, east!], hazard: 'closed' as const, until: 'Tonight', shut: true }
    const plan = planIn(town(), [shut])
    for (const by of ['car', 'motorbike', 'rickshaw'] as const) {
      const { routes } = plan(across(by))
      expect(routes[0]!.via, by).not.toContain('Main Road')
      expect(routes[0]!.minutes).toBeLessThan(usualOf(plan(across(by))).minutes)
    }
    expect(plan(across('walk')).routes[0]!.via).toContain('Main Road')
    expect(readRoute(plan(across('car'))).body).toMatch(/misses Main Road\.$/)
    // An ordinary closure leaves a way past, as at a cave-in with one lane open, so it costs far less.
    const past = planIn(town(), [{ ...shut, shut: undefined }])(across('car'))
    expect(usualOf(plan(across('car'))).minutes - usualOf(past).minutes).toBeCloseTo(20, 0)
  })
  it('gives directions that start, arrive and add up', () => {
    const [route] = planIn(town(), [flood(60)])(across('car')).routes
    expect(route!.steps[0]!.turn).toBe('start')
    expect(route!.steps.at(-1)!.turn).toBe('arrive')
    expect(route!.steps.filter((s) => s.turn === 'left' || s.turn === 'right')).toHaveLength(2)
    expect(route!.stretches.reduce((n, s) => n + s.minutes, 0)).toBeCloseTo(route!.minutes, 1)
    expect(route!.stretches.reduce((n, s) => n + s.km, 0)).toBeCloseTo(route!.km, 1)
  })
})

describe('leaving later', () => {
  it('reads the forecast between now and three hours', () => {
    expect([0, 1, 3].map((h) => readingAt({ now: 10, soon: 40 }, h))).toEqual([10, 20, 40])
    expect(signalAt(flood(10, 40), 2)).toMatchObject({ depthCm: { now: 30, soon: 30 } })
    const network = town()
    expect(conditionsOn(network, [flood(10, 40)], [], 3).depth[0]).toBeGreaterThan(conditionsOn(network, [flood(10, 40)], [], 0).depth[0]!)
  })
  it('names what gets worse when rising water closes the usual way', () => {
    const plan = planIn(town(), [flood(4, 90)])(across('car'))
    const late = plan.leave.find((l) => l.hours === 3)!
    expect(plan.leave[0]).toMatchObject({ hours: 0, because: null })
    expect(late.minutes).toBeGreaterThan(plan.leave[0]!.minutes)
    expect(late.because).toBe('Low bridge')
  })
  it('suggests waiting when the water is going down', () => {
    const only = buildNetwork([west!, east!], [road(0, 1, 'Main Road')])
    const plan = planIn(only, [flood(60, 0)])(across('car'))
    const reading = readRoute(plan)
    expect(reading.title).toBe('No safe way by car right now')
    expect(reading.tips[0]).toMatchObject({ kind: 'time', act: { change: { leaveIn: expect.any(Number) } } })
  })
})

/* ---------- Karachi ---------- */

describe('Karachi', () => {
  let planner: Planner
  const reports = seedCommunity(NOW).reports
  const signals = activeSignals(seedSignals(NOW), reports)
  const { commutes } = seedTravel(NOW)
  const trip = (from: string, to: string, by: TravelMode, leaveIn: Trip['leaveIn'] = 0): Trip => ({ from: needPlace(from), to: needPlace(to), by, leaveIn })
  beforeAll(() => {
    const network = openRoads()
    planner = createPlanner(network, openLines(network, busLines))
    planner.setCity({ signals, reports })
  })

  it('reaches every place on the list by road', () => {
    const start = needPlace('area-saddar')
    const lost = places.filter((p) => p !== start && !planner.plan({ from: start, to: p, by: 'car', leaveIn: 0 }, NOW, { brief: true }).routes.length)
    expect(lost.map((p) => p.name)).toEqual([])
  }, 30_000)
  it('never recommends water that is too deep while there is another way', () => {
    for (const by of ['car', 'motorbike'] as const) {
      const { routes } = planner.plan(trip('area-korangi', 'indus-valley-school-of-art', by), NOW)
      if (routes.some((r) => r.passable)) expect(routes[0]!.passable).toBe(true)
      expect(routes.filter((r) => r.tags.includes('usual'))).toHaveLength(1)
      expect(new Set(routes.map((r) => r.id)).size).toBe(routes.length)
    }
  })
  it('agrees with itself: every tile shows what the full plan then says', () => {
    for (const [from, to] of [['area-korangi', 'szabist'], ['area-nazimabad', 'area-clifton'], ['area-malir', 'ned-university']] as const) {
      const first = planner.plan(trip(from, to, 'car'), NOW)
      for (const by of travelModes) {
        const best = planner.plan(trip(from, to, by), NOW).routes[0]
        expect(Boolean(first.modes[by])).toBe(Boolean(best))
        if (best) expect(Math.abs(first.modes[by]!.minutes - best.minutes)).toBeLessThan(3)
        if (best) expect(first.modes[by]!.passable).toBe(best.passable)
      }
      const later = planner.plan(trip(from, to, 'car', 2), NOW).routes[0]!
      expect(Math.abs(first.leave.find((l) => l.hours === 2)!.minutes - later.minutes)).toBeLessThan(3)
    }
  }, 30_000)
  it('plans bus trips with a walk at both ends, and says when no line goes there', () => {
    const { routes } = planner.plan(trip('area-nazimabad', 'i-i-chundrigar-road-habib-bank-plaza', 'bus'), NOW)
    expect(routes[0]!.steps.some((s) => s.turn === 'board' && s.until && s.stops)).toBe(true)
    expect(routes[0]!.stretches[0]!.foot && routes[0]!.stretches.at(-1)!.foot).toBe(true)
    const none = planner.plan(trip('area-lyari', 'university-of-karachi', 'bus'), NOW)
    expect(none.routes).toEqual([])
    expect(readRoute(none).title).toBe('No bus line links these places')
  })
  it('warns Ayesha that the way to her parents is flooded, with a way round', () => {
    const parents = commutes.find((c) => c.id === 'parents')!
    const check = checkCommute(parents.id, planner.plan({ from: parents.from, to: parents.to, by: parents.by, leaveIn: 0 }, NOW, { brief: true }))!
    expect(check).toMatchObject({ level: 'critical', usual: { passable: false }, better: { passable: true } })
    expect(deepest(check.better!)).toBeLessThan(deepest(check.usual))
    expect(commuteAlert(parents, check, NOW)).toMatchObject({ kind: 'commute', recipientId: parents.ownerId, commuteId: 'parents', title: 'Ammi and Abbu: your usual way is under water', body: expect.stringContaining('too deep for a car. Go by ') })
  })
  it('stays quiet about a walk to school that is on time', () => {
    const school = commutes.find((c) => c.id === 'school')!
    const check = checkCommute(school.id, planner.plan({ from: school.from, to: school.to, by: school.by, leaveIn: 0 }, NOW, { brief: true }))!
    expect(commuteAlert(school, check, NOW)).toBeNull()
  })
  it('clears the usual way once the flood is dealt with', () => {
    const parents = commutes.find((c) => c.id === 'parents')!
    planner.setCity({ signals: signals.filter((s) => s.kind !== 'flood'), reports: reports.filter((r) => r.category !== 'flooding') })
    const { routes } = planner.plan({ from: parents.from, to: parents.to, by: parents.by, leaveIn: 0 }, NOW)
    planner.setCity({ signals, reports })
    expect(routes.every((r) => r.passable)).toBe(true)
  })
  it('names a pin by what is near it', () => {
    expect(placeAt(needPlace('mazar-e-quaid').position).name).toBe('Near Mazar-e-Quaid')
    expect(placeAt([25.1, 67.3]).name).toMatch(/^A spot in /)
  })
})
