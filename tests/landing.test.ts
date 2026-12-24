import { describe, expect, it } from 'vitest'
import { siteNav } from '@/config/public'
import { seedCommunity } from '@/data/community'
import { openRoads } from '@/data/routing/network'
import { cityData } from '@/data/source'
import { isOpen, isPublic } from '@/domain/community'
import { defaultView, noFilter, readView, writeView } from '@/domain/explorer'
import { lengthOf, type Network, type Road } from '@/domain/network'
import { DAY, figuresOf } from '@/domain/performance'
import { arrivals, firstAt, junctionNear, spread, veinPoint, veinsOf } from '@/domain/ripple'
import { changeOver, cityToday, latestMoments, pulseSources } from '@/domain/showcase'

const now = Date.now()
const reports = seedCommunity(now).reports.filter((r) => isPublic(r, null))

/** A square with one long way round: 0-1-2 along the top, 0-3-2 along the bottom, and 4 on its own. */
const tiny = (() => {
  const nodes: Network['nodes'] = [[24.9, 67], [24.9, 67.01], [24.9, 67.02], [24.88, 67.01], [25, 67.3]]
  const road = (from: number, to: number, both = true): Road => ({ from, to, both, km: lengthOf([nodes[from]!, nodes[to]!]) / 1000, path: [nodes[from]!, nodes[to]!], cls: 'primary', name: '', high: false, carsOnly: false })
  return { nodes, roads: [road(0, 1), road(1, 2, false), road(0, 3), road(3, 2)] }
})()

describe('a pulse through the streets', () => {
  it('takes the shortest way by road, in both directions of a one-way street', () => {
    const km = spread(tiny, 0)
    const [short, long] = [tiny.roads[0]!.km, tiny.roads[2]!.km]
    expect(km[2]).toBeCloseTo(2 * short, 3)
    expect(km[3]).toBeCloseTo(long, 3)
    expect(km[4]).toBe(Infinity)
    // Road 1 is one-way, away from the middle.
    expect(spread(tiny, 2)[0]).toBeCloseTo(2 * short, 3)
    expect([...spread(tiny, -1)].every((km) => km === Infinity)).toBe(true)
  })
  it('meets itself in the middle of a road it enters from both ends', () => {
    const veins = veinsOf(tiny)
    const { order, at } = arrivals(tiny, veins, spread(tiny, 0))
    // The far road is reached first from its nearer end, by way of the top.
    expect(at[order.indexOf(3)]).toBeCloseTo(2 * tiny.roads[0]!.km, 2)
    expect(order).toHaveLength(4)
  })
  it('never reaches a road that nothing leads to', () => {
    const island = { ...tiny, roads: [...tiny.roads, { ...tiny.roads[0]!, from: 4, to: 4, path: [tiny.nodes[4]!, tiny.nodes[4]!] }] }
    expect(arrivals(island, veinsOf(island), spread(island, 0)).order).toHaveLength(4)
  })
  it('finds its place in a rising list', () => {
    const rising = Float32Array.from([0, 1, 1, 4])
    expect([0, 1, 2, 9].map((v) => firstAt(rising, v))).toEqual([0, 1, 3, 4])
  })
  it('covers the real city, in order, from every report that leads one', () => {
    const network = openRoads()
    const veins = veinsOf(network)
    expect(veins.lines.every(Number.isFinite)).toBe(true)
    for (const { position } of pulseSources(reports, 3)) {
      const { order, at } = arrivals(network, veins, spread(network, junctionNear(network, position)))
      expect(order.length / veins.count).toBeGreaterThan(0.97)
      expect(at.every((km, i) => i === 0 || km >= at[i - 1]!)).toBe(true)
    }
  })
  it('draws north above south and east to the right', () => {
    const [[x1, y1], [x2, y2]] = [veinPoint([24.8, 67]), veinPoint([25, 67.2])]
    expect(x2).toBeGreaterThan(x1)
    expect(y2).toBeLessThan(y1)
  })
})

describe('what the public site says', () => {
  it('counts the city from its own reports and jobs', async () => {
    const history = await cityData.loadHistory()
    const today = cityToday(reports, history, now)
    expect(today.open).toBe(reports.filter(isOpen).length)
    expect(today.working).toBeGreaterThan(0)
    expect(today.working).toBeLessThan(today.open)
    expect(today.month).toEqual(figuresOf(history, { from: now - 28 * DAY, to: now }))
  })
  it('has nothing to say about an empty city, and does not break', () => {
    expect(cityToday([], [], now)).toMatchObject({ open: 0, working: 0, month: { fixHours: null, agreed: null } })
    expect(latestMoments([], 5)).toEqual([])
    expect(pulseSources([], 5)).toEqual([])
  })
  it('lists the newest steps first, one for each report, and keeps refusals private', () => {
    const moments = latestMoments(reports, 12)
    expect(moments).toHaveLength(12)
    expect(moments.every((m, i) => i === 0 || m.event.at <= moments[i - 1]!.event.at)).toBe(true)
    expect(new Set(moments.map((m) => m.report.id)).size).toBe(12)
    expect(latestMoments(reports, 99).some((m) => m.event.status === 'rejected')).toBe(false)
  })
  it('starts pulses from open reports in different areas, the most serious first', () => {
    const sources = pulseSources(reports, 9)
    expect(sources.every(isOpen)).toBe(true)
    expect(new Set(sources.map((r) => r.area)).size).toBe(sources.length)
    expect(sources[0]!.severity).toBe('critical')
  })
  it('compares the first four weeks on record with the last four', async () => {
    const history = await cityData.loadHistory()
    const { first, last, weeks } = changeOver(history, now)
    expect(weeks).toHaveLength(12)
    expect(first.fixed).toBeGreaterThan(100)
    expect(last).toEqual(cityToday(reports, history, now).month)
    expect(first).toEqual(figuresOf(history, { from: now - 84 * DAY, to: now - 56 * DAY }))
  })
  it('names each part of the page once', () => {
    expect(new Set(siteNav.map((s) => s.id)).size).toBe(siteNav.length)
  })
  it('opens the full map on exactly the view the preview showed', () => {
    const view = { ...defaultView, layers: ['flood' as const, 'pulse' as const], when: 'soon' as const, filter: noFilter }
    const read = readView(writeView(view), { areas: [], categories: [], departments: ['kwsc'] })
    expect(read).toMatchObject({ layers: ['flood', 'pulse'], when: 'soon' })
  })
})
