import { describe, expect, it } from 'vitest'
import { seedCommunity } from '@/data/community'
import { districts } from '@/data/geo/districts'
import { lines } from '@/data/geo/lines'
import { areas, categories, departments } from '@/data/karachi'
import { seedSignals, zones } from '@/data/signals'
import { mapPath } from '@/components/explorer/paths'
import { activeSignals, delayMinutes, districtAt, layerOf, levelOf, rank, signalsOn, zoneBorder, zoneFor, type CitySignal, type DistrictId } from '@/domain/city'
import { isHeld, isOpen } from '@/domain/community'
import {
  activeFilters, allLayers, bySeriousness, clusterPoints, defaultView, filterReports, heatOf, isLate, noFilter, readView, SPLIT_ZOOM, writeView,
  type MapFilter, type MapView,
} from '@/domain/explorer'
import { distance, distanceToLine, inKarachi, inPolygon, toPixels, type LatLng } from '@/domain/geo'

const NOW = 1_800_000_000_000
const { reports } = seedCommunity(NOW)
const signals = seedSignals(NOW)
const everyDistrict = districts.map((d) => d.id)
const signal = <K extends CitySignal['kind']>(id: string) => signals.find((s) => s.id === id) as Extract<CitySignal, { kind: K }>
const known = { areas, categories: categories.map((c) => c.id), departments: departments.map((d) => d.id) }
const read = (query: string) => readView(new URLSearchParams(query), known)

describe('city data', () => {
  it('links every reading to a real area, real reports and a unique id', () => {
    expect(new Set(signals.map((s) => s.id)).size).toBe(signals.length)
    for (const s of signals) {
      expect(areas, s.id).toContain(s.area)
      expect(inKarachi(s.at), s.id).toBe(true)
      expect(s.updatedAt, s.id).toBeLessThanOrEqual(NOW)
      for (const id of s.reportIds) expect(reports.map((r) => r.id), s.id).toContain(id)
    }
  })
  it('puts each reading close to the reports it is about', () => {
    for (const s of signals) for (const id of s.reportIds) {
      const { position } = reports.find((r) => r.id === id)!
      const metres = 'path' in s ? distanceToLine(position, s.path) : distance(position, s.at)
      expect(metres, `${s.id} and ${id}`).toBeLessThan(1500)
    }
  })
  it('draws roads and drains that never double back on themselves', () => {
    for (const [name, line] of Object.entries(lines) as [string, LatLng[]][]) for (let i = 1; i < line.length - 1; i++) {
      const [a, b, c] = [line[i - 1]!, line[i]!, line[i + 1]!]
      const along = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])
      expect(along / (Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) || 1), `${name}, point ${i}`).toBeGreaterThan(-0.3)
    }
  })
  it('gives every department one office for every district', () => {
    for (const id of new Set(zones.map((z) => z.departmentId))) {
      const covered = zones.filter((z) => z.departmentId === id).flatMap((z) => z.districts)
      expect([...covered].sort(), id).toEqual([...everyDistrict].sort())
    }
    for (const d of departments) expect(zones.some((z) => z.departmentId === d.id), d.id).toBe(true)
    expect(zoneFor(zones, 'kwsc', 'keamari')?.id).toBe('kwsc-west')
  })
})

describe('districts and zones', () => {
  it('finds the district of well-known places, and the nearest one for a point at sea', () => {
    const at = (p: LatLng) => districtAt(p, districts)?.id
    expect(at([24.8607, 67.0104])).toBe('south')
    expect(at([24.9655, 67.0655])).toBe('central')
    expect(at([24.8291, 67.133])).toBe('korangi')
    expect(everyDistrict).toContain(at([24.76, 66.95]))
    expect(districtAt([24.86, 67.01], [])).toBeUndefined()
  })
  it('writes every district name inside its own border', () => {
    for (const d of districts) expect(inPolygon(d.label, d.ring), d.id).toBe(true)
  })
  it('leaves out borders between two districts of the same zone', () => {
    const edges = (ids: DistrictId[]) => zoneBorder({ id: 'z', departmentId: 'kwsc', name: 'Z', districts: ids }, districts).reduce((n, line) => n + line.length - 1, 0)
    const points = (id: DistrictId) => districts.find((d) => d.id === id)!.ring.length
    expect(edges(['east'])).toBe(points('east'))
    expect(edges(['malir', 'korangi'])).toBeLessThan(points('malir') + points('korangi'))
    // Nothing is shared by two districts that do not touch.
    expect(edges(['keamari', 'malir'])).toBe(points('keamari') + points('malir'))
  })
})

describe('readings', () => {
  it('grades readings on the shared four levels, now and in three hours', () => {
    expect(levelOf(signal('flood-nagan'))).toBe('critical')
    expect([levelOf(signal('flood-quaidabad')), levelOf(signal('flood-quaidabad'), 'soon')]).toEqual(['low', 'high'])
    expect(rank(levelOf(signal('flood-kpt'), 'soon'))).toBeLessThan(rank(levelOf(signal('flood-kpt'))))
    expect(levelOf(signal('power-malir'))).toBe('low')
  })
  it('works out delays, and never a negative one', () => {
    expect(delayMinutes(signal<'traffic'>('traffic-suri'), 'now')).toBeGreaterThan(15)
    const quick = { ...signal<'traffic'>('traffic-expressway'), speedKmh: { now: 90, soon: 90 } }
    expect(delayMinutes(quick, 'now')).toBe(0)
  })
  it('clears a reading once every report behind it is closed', () => {
    const fixed = reports.map((r) => (r.id === 'KHI-2041' ? { ...r, status: 'confirmed' as const } : r))
    const ids = (list: CitySignal[]) => list.map((s) => s.id)
    expect(ids(activeSignals(signals, reports))).toContain('flood-nagan')
    expect(ids(activeSignals(signals, fixed))).not.toContain('flood-nagan')
    expect(ids(activeSignals(signals, []))).toContain('flood-saddar')
  })
  it('sorts a layer worst first and knows which layer a reading is on', () => {
    const levels = signalsOn('waste', signals, 'now').map((s) => rank(levelOf(s)))
    expect(levels).toEqual([...levels].sort((a, b) => b - a))
    expect([layerOf('drain'), layerOf('bin'), layerOf('road')]).toEqual(['waste', 'waste', 'roads'])
  })
})

describe('filters', () => {
  const by = (f: Partial<MapFilter>) => filterReports(reports, { ...noFilter, ...f }, NOW)
  it('shows open reports until told otherwise', () => {
    expect(by({}).every(isOpen)).toBe(true)
    expect(by({ state: 'closed' }).some(isOpen)).toBe(false)
    expect(by({}).length + by({ state: 'closed' }).length).toBe(by({ state: 'all' }).length)
  })
  it('narrows by each filter, and every filter finds something in the demo', () => {
    const checks: [Partial<MapFilter>, (r: (typeof reports)[number]) => boolean][] = [
      [{ severities: ['critical', 'high'] }, (r) => ['critical', 'high'].includes(r.severity)],
      [{ categories: ['flooding'] }, (r) => r.category === 'flooding'],
      [{ department: 'kwsc' }, (r) => r.departmentId === 'kwsc'],
      [{ area: 'Orangi Town' }, (r) => r.area === 'Orangi Town'],
      [{ age: 'day' }, (r) => NOW - r.createdAt <= 86_400_000],
      [{ confirmed: 50 }, (r) => r.confirmCount >= 50],
      [{ late: true }, (r) => isLate(r, NOW)],
    ]
    for (const [filter, holds] of checks) {
      const got = by(filter)
      expect(got.length, JSON.stringify(filter)).toBeGreaterThan(0)
      expect(got.length, JSON.stringify(filter)).toBeLessThan(by({}).length)
      expect(got.every(holds), JSON.stringify(filter)).toBe(true)
    }
  })
  it('combines filters, and lists only the ones in use', () => {
    const both = by({ severities: ['high'], department: 'kwsc' })
    expect(both.every((r) => r.severity === 'high' && r.departmentId === 'kwsc')).toBe(true)
    expect(activeFilters(noFilter)).toEqual([])
    expect(activeFilters({ ...noFilter, late: true, severities: ['high'] }).sort()).toEqual(['late', 'severities'])
  })
})

describe('the view in the address', () => {
  it('writes nothing for the default view', () => {
    expect(writeView(defaultView).toString()).toBe('')
    expect(read('')).toEqual(defaultView)
  })
  it('survives a round trip with everything changed', () => {
    const view: MapView = {
      layers: ['heat', 'traffic', 'zones'], when: 'soon', heat: 'waiting', zonesOf: 'ke',
      filter: { state: 'all', severities: ['high', 'critical'], categories: ['water', 'waste'], department: 'kwsc', area: 'Orangi Town', age: 'week', confirmed: 10, late: true },
      selection: { kind: 'district', id: 'east' },
    }
    const back = read(writeView(view).toString())
    expect({ ...back, filter: { ...back.filter, categories: [...back.filter.categories].sort() } }).toEqual({ ...view, filter: { ...view.filter, categories: ['waste', 'water'] } })
  })
  it('remembers that every layer was switched off', () => {
    expect(read(writeView({ ...defaultView, layers: [] }).toString()).layers).toEqual([])
    expect(read(writeView({ ...defaultView, layers: allLayers }).toString()).layers).toEqual(allLayers)
  })
  it('ignores anything it does not know', () => {
    expect(read('layers=reports,lava&when=never&heat=x&zones=nobody&state=?&severity=awful&category=ufo&department=x&area=Atlantis&age=x&confirmed=7&late=yes'))
      .toEqual({ ...defaultView, layers: ['reports'] })
  })
  it('makes a short link to one report', () => {
    expect(mapPath('KHI-2041')).toBe('/citizen/map?report=KHI-2041')
    expect(read('report=KHI-2041').selection).toEqual({ kind: 'report', id: 'KHI-2041' })
  })
})

describe('markers and heat', () => {
  const sorted = [...reports].sort(bySeriousness)
  it('keeps every report in exactly one group, led by the most serious', () => {
    for (const zoom of [10, 12, 14]) {
      const groups = clusterPoints(sorted, zoom)
      expect(groups.flatMap((g) => g.items.map((r) => r.id)).sort()).toEqual(reports.map((r) => r.id).sort())
      for (const g of groups) {
        expect(g.at).toEqual(g.items[0]!.position)
        expect(g.items.every((r) => rank(r.severity) <= rank(g.items[0]!.severity))).toBe(true)
      }
    }
  })
  it('never lets two groups overlap, and splits them all when close up', () => {
    const at = clusterPoints(sorted, 12).map((g) => toPixels(g.at, 12))
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1])).toBeGreaterThanOrEqual(40)
    expect(clusterPoints(sorted, SPLIT_ZOOM)).toHaveLength(reports.length)
    expect(clusterPoints(sorted, 10).length).toBeLessThan(clusterPoints(sorted, 14).length)
  })
  it('keeps heat between 0 and 1 in every mode', () => {
    for (const mode of ['danger', 'confirmed', 'waiting'] as const) for (const r of reports.filter((x) => !isHeld(x))) {
      expect(heatOf(r, mode, NOW), `${mode} ${r.id}`).toBeGreaterThan(0)
      expect(heatOf(r, mode, NOW), `${mode} ${r.id}`).toBeLessThanOrEqual(1)
    }
  })
})
