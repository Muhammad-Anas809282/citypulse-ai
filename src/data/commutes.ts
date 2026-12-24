import { defaultAlerts, type Commute, type Journey, type Place, type Weekday } from '@/domain/commute'
import { DEMO_CITIZEN_ID } from './community'
import { needPlace } from './destinations'

/** Demo commutes and past trips for Ayesha, who lives in Gulshan and teaches in Block 13. */

const home: Place = { id: 'ayesha-home', name: 'Home', area: 'Gulshan-e-Iqbal', position: [24.9216, 67.0897], kind: 'home' }
const school: Place = { id: 'ayesha-school', name: 'School, Block 13', area: 'Gulshan-e-Iqbal', position: [24.9106, 67.0838], kind: 'work' }
const parents: Place = { id: 'ayesha-parents', name: 'Ammi and Abbu', area: 'North Karachi', position: [24.9806, 67.0662], kind: 'home' }

export interface TravelSnapshot {
  commutes: Commute[]
  journeys: Journey[]
}

const DAY = 86_400_000

interface Pattern {
  commute: Omit<Commute, 'ownerId' | 'createdAt'>
  km: number
  usual: number
  /** Usual roads or lines, and the way round. */
  via: string[]
  round: { via: string[]; avoided: string }
  /** Extra minutes on one weekday, when it is always worse. */
  slow?: { day: Weekday; extra: number }
}

const patterns = (): Pattern[] => [
  {
    commute: { id: 'school', name: 'School', kind: 'work', from: home, to: school, by: 'walk', days: [1, 2, 3, 4, 5], leaveAt: '07:20', alerts: defaultAlerts },
    km: 2.2, usual: 28, via: ['Sardar Ali Sabri Road'], round: { via: ['Allama Shabbir Ahmed Usmani Road'], avoided: 'Open manhole outside NIPA' }, slow: { day: 3, extra: 6 },
  },
  {
    commute: { id: 'evening-class', name: 'Evening class', kind: 'study', from: home, to: needPlace('iba-city-campus'), by: 'bus', days: [1, 3], leaveAt: '16:45', alerts: { ...defaultAlerts, delay: 20 } },
    km: 12.3, usual: 60, via: ['University Road bus'], round: { via: ['University Road bus', 'Clifton bus'], avoided: 'Water at Hassan Square' }, slow: { day: 3, extra: 9 },
  },
  {
    commute: { id: 'parents', name: 'Ammi and Abbu', kind: 'other', from: home, to: parents, by: 'car', days: [5, 0], leaveAt: '11:00', alerts: defaultAlerts },
    km: 7.5, usual: 17, via: ['Rashid Minhas Road', 'Nagan Flyover'], round: { via: ['Maulana Shaukat Ali Khan Road', 'Rashid Minhas Road'], avoided: 'Water at Nagan Chowrangi' },
  },
]

/** Small, fixed differences, so the history looks lived in and reads the same on every reset. */
const drift = [0, 2, -1, 3, 1, -2, 4, 0, 1, 7, -1, 2]
const WEEKS = 3

export function seedTravel(now: number): TravelSnapshot {
  const all = patterns()
  const journeys: Journey[] = []
  for (let back = 1; back <= WEEKS * 7; back++) {
    const date = new Date(now - back * DAY)
    for (const [k, p] of all.entries()) {
      const day = date.getDay() as Weekday
      if (!p.commute.days.includes(day)) continue
      const [hour, minute] = p.commute.leaveAt.split(':').map(Number) as [number, number]
      const at = new Date(date).setHours(hour, minute + (back % 4), 0, 0)
      const own = drift[(back + k * 5) % drift.length]!
      const slow = p.slow?.day === day ? p.slow.extra : 0
      // Every fourth trip or so, the planner sent her another way.
      const round = (back + k) % 4 === 0
      const expected = p.usual + slow + (round ? 3 : 0)
      journeys.push({
        id: `seed-${p.commute.id}-${back}`, ownerId: DEMO_CITIZEN_ID, commuteId: p.commute.id, from: p.commute.from, to: p.commute.to, by: p.commute.by,
        startedAt: at, minutes: expected + own, expected, usualWay: round ? expected + own + 8 + (back % 5) : expected + own,
        km: p.km + (round ? 0.8 : 0), via: round ? p.round.via : p.via, avoided: round ? [p.round.avoided] : [],
      })
    }
  }
  return {
    commutes: all.map(({ commute }) => ({ ...commute, ownerId: DEMO_CITIZEN_ID, createdAt: now - 40 * DAY })),
    journeys: journeys.sort((a, b) => b.startedAt - a.startedAt),
  }
}
