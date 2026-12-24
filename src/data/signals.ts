import type { BinSignal, CitySignal, DrainSignal, FloodSignal, PowerSignal, RoadSignal, TrafficSignal, Zone } from '@/domain/city'
import { distance, type LatLng } from '@/domain/geo'
import type { PulseDay } from '@/domain/pulse'
import { seeded } from '@/lib/random'
import { lines } from './geo/lines'

/**
 * Mock city readings. The roads and drains are real places. Every number on them is invented for the
 * demo, so screens that show these carry a DemoTag.
 */

const MIN = 60_000
const HR = 60 * MIN

/** A patch of ground with an uneven edge, the way water or an outage really spreads. */
function patch([lat, lng]: LatLng, metres: number, seed: number, stretch = 1): LatLng[] {
  const random = seeded(seed)
  return Array.from({ length: 22 }, (_, i) => {
    const angle = (i / 22) * 2 * Math.PI
    const wave = 0.86 + 0.14 * Math.sin(angle * 3 + seed) + 0.1 * (random.next() - 0.5)
    const reach = (metres * wave) / 111_195
    return [lat + reach * Math.sin(angle), lng + (reach * stretch * Math.cos(angle)) / Math.cos((lat * Math.PI) / 180)]
  })
}

const midway = (path: LatLng[]) => path[Math.floor(path.length / 2)]!
const lengthKm = (path: LatLng[]) => path.slice(1).reduce((sum, p, i) => sum + distance(path[i]!, p), 0) / 1000

type Seed<T extends CitySignal, Made extends keyof T = never> = Omit<T, 'kind' | 'updatedAt' | 'reportIds' | Made> & { ago: number; reportIds?: string[] }

const flood = (s: Seed<FloodSignal, 'ring'> & { reach: number; seed: number; stretch?: number }) => {
  const { reach, seed, stretch, ...rest } = s
  return { ...rest, kind: 'flood' as const, ring: patch(s.at, reach, seed, stretch) }
}
const traffic = (s: Seed<TrafficSignal, 'km' | 'at'>) => ({ ...s, kind: 'traffic' as const, at: midway(s.path), km: lengthKm(s.path) })
const road = (s: Seed<RoadSignal>) => ({ ...s, kind: 'road' as const })
const drain = (s: Seed<DrainSignal>) => ({ ...s, kind: 'drain' as const })
const bin = (s: Seed<BinSignal>) => ({ ...s, kind: 'bin' as const })
const power = (s: Omit<Seed<PowerSignal, 'ring' | 'startedAt' | 'backAt'>, never> & { reach: number; seed: number; began: number; back: number | null }) => {
  const { reach, seed, ...rest } = s
  return { ...rest, kind: 'power' as const, ring: patch(s.at, reach, seed) }
}

const signalSeeds = [
  /* Flooding */
  flood({ id: 'flood-nagan', title: 'Nagan Chowrangi and the flyover ramps', area: 'North Karachi', at: [24.9655, 67.0655], reach: 1050, seed: 3, stretch: 1.15, depthCm: { now: 52, soon: 64 }, ago: 6 * MIN, reportIds: ['KHI-2041'], note: 'The drain by the petrol pump is blocked. Two lanes toward Sakhi Hassan are closed.' }),
  flood({ id: 'flood-orangi', title: 'Sector 11½, along the nullah', area: 'Orangi Town', at: [24.9492, 66.9995], reach: 950, seed: 8, depthCm: { now: 38, soon: 55 }, ago: 9 * MIN, reportIds: ['KHI-2034'], note: 'Water is entering ground floors on Street 14 while the main pump is repaired.' }),
  flood({ id: 'flood-kpt', title: 'KPT underpass, Clifton', area: 'Clifton', at: [24.8168, 67.0325], reach: 620, seed: 12, stretch: 1.3, depthCm: { now: 30, soon: 22 }, ago: 14 * MIN, reportIds: ['KHI-2015'], note: 'Pumps are running and the level is falling. Small cars should still go around.' }),
  flood({ id: 'flood-causeway', title: 'Korangi Causeway', area: 'Korangi', at: [24.8282, 67.0985], reach: 900, seed: 15, stretch: 1.35, depthCm: { now: 34, soon: 48 }, ago: 11 * MIN, reportIds: ['KHI-2027'], note: 'The Malir river is high. Traffic police turn cars back when water covers the kerb.' }),
  flood({ id: 'flood-johar', title: 'Johar Mor service road', area: 'Gulistan-e-Jauhar', at: [24.9052, 67.1148], reach: 560, seed: 21, depthCm: { now: 18, soon: 26 }, ago: 17 * MIN, reportIds: ['KHI-2033'], note: 'Drain water, not rain. It rises even when it is dry.' }),
  flood({ id: 'flood-saddar', title: 'Urdu Bazaar and Burns Road', area: 'Saddar', at: [24.8572, 67.0142], reach: 640, seed: 27, depthCm: { now: 12, soon: 31 }, ago: 20 * MIN, note: 'Shallow now. These streets fill quickly because the drains meet here.' }),
  flood({ id: 'flood-powerhouse', title: 'Power House service lane', area: 'North Karachi', at: [24.985, 67.0635], reach: 520, seed: 33, depthCm: { now: 16, soon: 24 }, ago: 25 * MIN, reportIds: ['KHI-2018'], note: 'Rain from three days ago has not drained away.' }),
  flood({ id: 'flood-quaidabad', title: 'Quaidabad, below the railway line', area: 'Landhi', at: [24.8572, 67.2085], reach: 760, seed: 39, depthCm: { now: 6, soon: 28 }, ago: 22 * MIN, note: 'Dry now. Water collects here within an hour of heavy rain.' }),

  /* Traffic */
  traffic({ id: 'traffic-suri', title: 'Shahrah-e-Sher Shah Suri, to Nagan Chowrangi', area: 'Nazimabad', path: lines.suri, usualKmh: 38, speedKmh: { now: 9, soon: 8 }, ago: 3 * MIN, reportIds: ['KHI-2041'], note: 'Queues from the flooded junction reach back past Five Star Chowrangi.' }),
  traffic({ id: 'traffic-chundrigar', title: 'I.I. Chundrigar Road', area: 'Saddar', path: lines.chundrigar, usualKmh: 26, speedKmh: { now: 9, soon: 12 }, ago: 3 * MIN, reportIds: ['KHI-2035'], note: 'The signal at Shaheen Complex is dark, so all four sides move by hand.' }),
  traffic({ id: 'traffic-university-east', title: 'University Road, NIPA to Safoora', area: 'Gulistan-e-Jauhar', path: lines['university-east'], usualKmh: 42, speedKmh: { now: 19, soon: 16 }, ago: 4 * MIN, note: 'One lane at the cave-in near Safoora, and bus lane works beside it.' }),
  traffic({ id: 'traffic-university-west', title: 'University Road, Hassan Square to NIPA', area: 'Gulshan-e-Iqbal', path: lines['university-west'], usualKmh: 38, speedKmh: { now: 24, soon: 20 }, ago: 4 * MIN, note: 'Slow at the bus lane works, then clear.' }),
  traffic({ id: 'traffic-faisal-west', title: 'Shahrah-e-Faisal, Metropole to Karsaz', area: 'PECHS', path: lines['faisal-west'], usualKmh: 48, speedKmh: { now: 26, soon: 18 }, ago: 2 * MIN, note: 'Heavy toward the airport. The slow lane is closed under the loose billboard at Nursery.' }),
  traffic({ id: 'traffic-faisal-east', title: 'Shahrah-e-Faisal, Karsaz to Malir Halt', area: 'Malir', path: lines['faisal-east'], usualKmh: 55, speedKmh: { now: 46, soon: 34 }, ago: 2 * MIN, note: 'Moving well.' }),
  traffic({ id: 'traffic-rashid-minhas', title: 'Rashid Minhas Road', area: 'Gulshan-e-Iqbal', path: lines['rashid-minhas'], usualKmh: 40, speedKmh: { now: 25, soon: 27 }, ago: 5 * MIN, reportIds: ['KHI-2040'], note: 'The left lane is wet and narrow near the burst water line.' }),
  traffic({ id: 'traffic-jinnah', title: 'M.A. Jinnah Road', area: 'Saddar', path: lines.jinnah, usualKmh: 24, speedKmh: { now: 15, soon: 11 }, ago: 4 * MIN, note: 'Busy around the markets, as on most afternoons.' }),
  traffic({ id: 'traffic-korangi', title: 'Korangi Road', area: 'Korangi', path: lines.korangi, usualKmh: 45, speedKmh: { now: 21, soon: 14 }, ago: 6 * MIN, note: 'Drivers avoiding the causeway are using this road.' }),
  traffic({ id: 'traffic-landhi', title: 'Landhi Road to Quaidabad', area: 'Landhi', path: lines.landhi, usualKmh: 40, speedKmh: { now: 33, soon: 28 }, ago: 7 * MIN, note: 'Moving, with trucks in the slow lane.' }),
  traffic({ id: 'traffic-pakistan', title: 'Shahrah-e-Pakistan', area: 'Nazimabad', path: lines.pakistan, usualKmh: 42, speedKmh: { now: 34, soon: 26 }, ago: 5 * MIN, note: 'Moving. Some traffic is diverted here from Nagan Chowrangi.' }),
  traffic({ id: 'traffic-expressway', title: 'Lyari Expressway', area: 'Nazimabad', path: lines.expressway, usualKmh: 72, speedKmh: { now: 68, soon: 64 }, ago: 3 * MIN, note: 'Clear in both directions.' }),
  traffic({ id: 'traffic-mauripur', title: 'Mauripur Road', area: 'Lyari', path: lines.mauripur, usualKmh: 34, speedKmh: { now: 22, soon: 20 }, ago: 8 * MIN, note: 'Port trucks are queueing in the left lane.' }),

  /* Road hazards */
  road({ id: 'road-safoora', title: 'Cave-in on the Safoora service road', area: 'Gulistan-e-Jauhar', at: [24.9387, 67.1557], path: lines['university-east'].slice(-3), hazard: 'closed', until: 'Refilling starts after 11 pm', ago: 4 * HR, reportIds: ['KHI-2030'], note: 'A hole the size of a car. Barriers stand on both sides.' }),
  road({ id: 'road-brt', title: 'Bus lane works on University Road', area: 'Gulshan-e-Iqbal', at: midway(lines['university-west']), path: lines['university-west'], hazard: 'works', until: 'Long-term works', ago: 26 * HR, note: 'Two lanes instead of three. Crossings move from week to week.' }),
  road({ id: 'road-estate', title: 'Broken surface on Estate Avenue', area: 'SITE', at: [24.9098, 67.0121], path: lines.estate, hazard: 'broken', until: 'No date given', ago: 5 * HR, reportIds: ['KHI-2028'], note: 'Container trucks swerve into the oncoming side to avoid the holes.' }),
  road({ id: 'road-landhi', title: 'Potholes on Landhi Road', area: 'Landhi', at: [24.844, 67.1842], path: lines.landhi.slice(-9, -4), hazard: 'broken', until: 'Inspection booked', ago: 9 * HR, reportIds: ['KHI-2016'], note: 'Eleven holes along the bus side. They cannot be seen when it rains.' }),
  road({ id: 'road-minhas', title: 'Dug up for a water line repair', area: 'Gulshan-e-Iqbal', at: [24.9128, 67.1035], path: lines['rashid-minhas'].slice(2, 5), hazard: 'works', until: 'Tonight', ago: 40 * MIN, reportIds: ['KHI-2040'], note: 'The left lane is closed while the pipe is repaired.' }),

  /* Drains and waste */
  drain({ id: 'drain-gujjar', title: 'Gujjar Nullah', area: 'North Karachi', at: midway(lines.gujjar), path: lines.gujjar, blocked: 82, ago: 50 * MIN, note: 'Plastic and rubble at three bridges. This is the drain that Nagan Chowrangi empties into.' }),
  drain({ id: 'drain-orangi', title: 'Orangi Nullah', area: 'Orangi Town', at: midway(lines.orangi), path: lines.orangi, blocked: 71, ago: 55 * MIN, reportIds: ['KHI-2025', 'KHI-2034'], note: 'Household waste is dumped along Sector 10.' }),
  drain({ id: 'drain-lyari', title: 'Lyari River', area: 'Lyari', at: midway(lines.lyari), path: lines.lyari, blocked: 44, ago: 2 * HR, note: 'Flowing, but slower than usual below the expressway.' }),
  drain({ id: 'drain-malir', title: 'Malir River', area: 'Korangi', at: midway(lines.malir), path: lines.malir, blocked: 22, ago: 2 * HR, note: 'Clear. The river is high from rain upstream.' }),
  bin({ id: 'bin-nazimabad', title: 'Skip at Nazimabad No. 3', area: 'Nazimabad', at: [24.9059, 67.0307], full: 130, daysWaiting: 7, ago: 5 * HR, reportIds: ['KHI-2031'], note: 'Bags are blocking half of the school gate.' }),
  bin({ id: 'bin-empress', title: 'Empress Market collection point', area: 'Saddar', at: [24.8608, 67.0262], full: 115, daysWaiting: 3, ago: 3 * HR, reportIds: ['KHI-2020'], note: 'Market waste arrives faster than one truck can lift it.' }),
  bin({ id: 'bin-agrataj', title: 'Agra Taj Colony collection point', area: 'Lyari', at: [24.8716, 66.982], full: 15, daysWaiting: 0, ago: 5 * HR, note: 'Lifted this morning. Back on the Tuesday and Friday route.' }),
  bin({ id: 'bin-babar', title: 'Babar Market skips', area: 'Landhi', at: [24.8486, 67.187], full: 88, daysWaiting: 2, ago: 4 * HR, note: 'Next collection is due tomorrow morning.' }),
  bin({ id: 'bin-site', title: 'Metroville transfer point', area: 'SITE', at: [24.9185, 66.9985], full: 74, daysWaiting: 1, ago: 6 * HR, note: 'On schedule.' }),
  bin({ id: 'bin-korangi', title: 'Korangi No. 2½ skips', area: 'Korangi', at: [24.8322, 67.122], full: 62, daysWaiting: 1, ago: 6 * HR, note: 'On schedule.' }),
  bin({ id: 'bin-johar', title: 'Johar Block 14 collection point', area: 'Gulistan-e-Jauhar', at: [24.9142, 67.129], full: 96, daysWaiting: 4, ago: 7 * HR, reportIds: ['KHI-2013'], note: 'Building rubble is mixed in, so the usual truck cannot lift it.' }),

  /* Electricity */
  power({ id: 'power-korangi5', title: 'Korangi No. 5 feeder', area: 'Korangi', at: [24.8291, 67.133], reach: 850, seed: 44, homes: 3200, planned: false, began: 30 * MIN, back: 2 * HR, ago: 12 * MIN, reportIds: ['KHI-2039'], note: 'Switched off on purpose, because a wire is sparking over the footpath.' }),
  power({ id: 'power-landhi6', title: 'Landhi No. 6 transformer', area: 'Landhi', at: [24.8467, 67.1898], reach: 700, seed: 47, homes: 1400, planned: false, began: 70 * MIN, back: null, ago: 20 * MIN, reportIds: ['KHI-2012'], note: 'It trips every evening when the shops switch on.' }),
  power({ id: 'power-discomor', title: 'Sector 11-B, near Disco Mor', area: 'North Karachi', at: [24.9768, 67.0655], reach: 620, seed: 52, homes: 900, planned: false, began: 4 * HR, back: 3 * HR, ago: 35 * MIN, reportIds: ['KHI-2032'], note: 'A cable came down at the bus stop.' }),
  power({ id: 'power-lyari', title: 'Cheel Chowk feeder', area: 'Lyari', at: [24.8737, 67.0083], reach: 680, seed: 58, homes: 6400, planned: false, began: 100 * MIN, back: 90 * MIN, ago: 15 * MIN, note: 'An underground fault. The crew has found the spot.' }),
  power({ id: 'power-orangi', title: 'Orangi Sector 5 feeder', area: 'Orangi Town', at: [24.9392, 66.9888], reach: 720, seed: 61, homes: 2700, planned: false, began: 3 * HR, back: 4 * HR, ago: 25 * MIN, note: 'Switched off because water reached the ground-floor meters.' }),
  power({ id: 'power-malir', title: 'Malir Khokhrapar, planned maintenance', area: 'Malir', at: [24.8975, 67.199], reach: 780, seed: 63, homes: 2600, planned: true, began: 2 * HR, back: 1 * HR, ago: 2 * HR, note: 'Announced two days ago. Power returns by evening.' }),
]

export function seedSignals(now: number): CitySignal[] {
  return signalSeeds.map((seed) => {
    const { ago, reportIds = [], ...rest } = seed
    const base = { ...rest, reportIds, updatedAt: now - ago }
    if (base.kind !== 'power') return base as CitySignal
    const { began, back, ...outage } = base
    return { ...outage, startedAt: now - began, backAt: back === null ? null : now + back }
  })
}

/** Demo zones, made of whole districts. Real departments draw their own, which phase 7 will let them edit. */
export const zones: Zone[] = [
  { id: 'kwsc-east', departmentId: 'kwsc', name: 'KWSC East', districts: ['east'] },
  { id: 'kwsc-central', departmentId: 'kwsc', name: 'KWSC Central', districts: ['central'] },
  { id: 'kwsc-west', departmentId: 'kwsc', name: 'KWSC West', districts: ['west', 'keamari'] },
  { id: 'kwsc-south', departmentId: 'kwsc', name: 'KWSC South', districts: ['south'] },
  { id: 'kwsc-bulk', departmentId: 'kwsc', name: 'KWSC Malir and Korangi', districts: ['malir', 'korangi'] },
  { id: 'kmc-north', departmentId: 'kmc', name: 'KMC North', districts: ['central', 'west'] },
  { id: 'kmc-south', departmentId: 'kmc', name: 'KMC South', districts: ['south', 'keamari'] },
  { id: 'kmc-east', departmentId: 'kmc', name: 'KMC East', districts: ['east', 'malir', 'korangi'] },
  { id: 'sswmb-1', departmentId: 'sswmb', name: 'SSWMB Zone 1', districts: ['south', 'east'] },
  { id: 'sswmb-2', departmentId: 'sswmb', name: 'SSWMB Zone 2', districts: ['malir', 'korangi'] },
  { id: 'sswmb-3', departmentId: 'sswmb', name: 'SSWMB Zone 3', districts: ['central', 'west', 'keamari'] },
  { id: 'ke-1', departmentId: 'ke', name: 'K-Electric Region 1', districts: ['south', 'keamari'] },
  { id: 'ke-2', departmentId: 'ke', name: 'K-Electric Region 2', districts: ['malir', 'korangi'] },
  { id: 'ke-3', departmentId: 'ke', name: 'K-Electric Region 3', districts: ['east'] },
  { id: 'ke-4', departmentId: 'ke', name: 'K-Electric Region 4', districts: ['central', 'west'] },
  { id: 'traffic-south', departmentId: 'traffic', name: 'Traffic South', districts: ['south'] },
  { id: 'traffic-east', departmentId: 'traffic', name: 'Traffic East', districts: ['east'] },
  { id: 'traffic-central', departmentId: 'traffic', name: 'Traffic Central', districts: ['central'] },
  { id: 'traffic-west', departmentId: 'traffic', name: 'Traffic West', districts: ['west', 'keamari'] },
  { id: 'traffic-malir', departmentId: 'traffic', name: 'Traffic Malir and Korangi', districts: ['malir', 'korangi'] },
  { id: 'dc-south', departmentId: 'commissioner', name: 'Deputy Commissioner South', districts: ['south'] },
  { id: 'dc-east', departmentId: 'commissioner', name: 'Deputy Commissioner East', districts: ['east'] },
  { id: 'dc-central', departmentId: 'commissioner', name: 'Deputy Commissioner Central', districts: ['central'] },
  { id: 'dc-west', departmentId: 'commissioner', name: 'Deputy Commissioner West', districts: ['west'] },
  { id: 'dc-korangi', departmentId: 'commissioner', name: 'Deputy Commissioner Korangi', districts: ['korangi'] },
  { id: 'dc-malir', departmentId: 'commissioner', name: 'Deputy Commissioner Malir', districts: ['malir'] },
  { id: 'dc-keamari', departmentId: 'commissioner', name: 'Deputy Commissioner Keamari', districts: ['keamari'] },
]

/** Thirteen past days, oldest first. The rain began three days ago. */
const pastScores: PulseDay['scores'][] = [
  [84, 74, 72, 88, 79, 90, 91], [85, 76, 73, 87, 78, 91, 92], [83, 77, 75, 88, 80, 90, 91], [84, 75, 76, 89, 80, 89, 92], [86, 77, 77, 88, 78, 90, 93],
  [87, 79, 76, 89, 81, 92, 93], [85, 80, 78, 90, 82, 92, 92], [86, 78, 77, 89, 80, 91, 93], [84, 79, 75, 88, 81, 92, 92], [83, 76, 73, 86, 77, 91, 92],
  [76, 63, 62, 83, 67, 90, 91], [69, 53, 53, 80, 57, 89, 90], [66, 48, 49, 80, 52, 90, 90],
].map(([south, central, east, west, korangi, malir, keamari]) => ({ south: south!, central: central!, east: east!, west: west!, korangi: korangi!, malir: malir!, keamari: keamari! }))

export const seedPulseHistory = (now: number): PulseDay[] => pastScores.map((scores, i) => ({ at: now - (pastScores.length - i) * 24 * HR, scores }))
