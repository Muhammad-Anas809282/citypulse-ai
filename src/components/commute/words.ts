import { ArrowUp, BusFront, CornerUpLeft, CornerUpRight, Flag, Footprints, MapPin, MoveUpLeft, MoveUpRight, Undo2, type LucideIcon } from 'lucide-react'
import { placeIcon } from '@/config/travel'
import { formatMinutes, weekOrder, type HazardKind, type Place, type RouteHazard, type RouteTag, type Step, type Turn, type Weekday } from '@/domain/commute'
import { formatDistance } from '@/domain/geo'
import type { Tone } from '../ui'

/** The words and symbols of Smart commute, in one place. */

export const tagText: Record<RouteTag, { label: string; tone: Tone }> = {
  recommended: { label: 'Recommended', tone: 'primary' },
  fastest: { label: 'Fastest', tone: 'neutral' },
  calmest: { label: 'Fewest hazards', tone: 'neutral' },
  shortest: { label: 'Shortest', tone: 'neutral' },
  usual: { label: 'Usual way', tone: 'neutral' },
}

export const hazardName: Record<HazardKind, string> = { water: 'Water', traffic: 'Slow traffic', road: 'Road hazard', report: 'Citizen report' }

/** "About 28 cm deep, after 14 min". */
export function hazardDetail(h: RouteHazard): string {
  const when = h.atMinute < 1 ? 'at the start' : `after ${formatMinutes(h.atMinute)}`
  const what = h.kind === 'water' ? `About ${h.depthCm} cm deep` : hazardName[h.kind]
  const cost = h.adds >= 1 ? `, adds ${formatMinutes(h.adds)}` : ''
  return `${what} ${when}${cost}`
}

/** One line for a whole route. */
export function troubleLine(hazards: RouteHazard[]): string {
  if (!hazards.length) return 'Nothing reported on this way'
  const count = (kind: HazardKind) => hazards.filter((h) => h.kind === kind).length
  const [water, traffic, road, report] = [count('water'), count('traffic'), count('road'), count('report')]
  const parts = [
    water && `water in ${water} ${water === 1 ? 'place' : 'places'}`,
    traffic && 'slow traffic',
    road && `${road} road ${road === 1 ? 'hazard' : 'hazards'}`,
    report && `${report} ${report === 1 ? 'report' : 'reports'}`,
  ].filter(Boolean)
  const text = parts.join(', ')
  return text[0]!.toUpperCase() + text.slice(1)
}

export const turnIcon: Record<Turn, LucideIcon> = {
  start: MapPin, straight: ArrowUp, 'slight-left': MoveUpLeft, left: CornerUpLeft, 'slight-right': MoveUpRight, right: CornerUpRight, back: Undo2, walk: Footprints, board: BusFront, arrive: Flag,
}

/** Pins are named by what is near them, which needs a few more words inside a sentence. */
const inSentence = (name: string) => name.replace(/^Near /, 'the spot near ').replace(/^A spot /, 'a spot ').replace(/^My /, 'your ')

export function stepText({ turn, name, until }: Step): string {
  const road = name || 'the main road'
  switch (turn) {
    case 'start': return `Set off on ${road}`
    case 'straight': return `Carry on along ${road}`
    case 'slight-left': return `Bear left onto ${road}`
    case 'left': return `Turn left onto ${road}`
    case 'slight-right': return `Bear right onto ${road}`
    case 'right': return `Turn right onto ${road}`
    case 'back': return `Turn back along ${road}`
    case 'walk': return `Walk to ${inSentence(name)}`
    case 'board': return `Take the ${name} to ${until}`
    case 'arrive': return `Arrive at ${inSentence(name)}`
  }
}

export const stepDetail = (s: Step) => `${formatDistance(s.km * 1000)}, ${formatMinutes(s.minutes)}${s.stops ? `, ${s.stops} ${s.stops === 1 ? 'stop' : 'stops'}` : ''}`

export const iconOfPlace = (place: Place) => placeIcon[place.kind]

export const dayShort: Record<Weekday, string> = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' }
export const dayName: Record<Weekday, string> = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' }

/** "Every day", "Mon to Fri", "Mon and Wed". */
export function daysText(days: Weekday[]): string {
  const own = weekOrder.filter((d) => days.includes(d))
  if (own.length === 7) return 'Every day'
  const run = own.length > 2 && own.every((d, i) => i === 0 || weekOrder.indexOf(d) === weekOrder.indexOf(own[i - 1]!) + 1)
  if (run) return `${dayShort[own[0]!]} to ${dayShort[own.at(-1)!]}`
  return own.map((d) => dayShort[d]).join(', ').replace(/, (\w+)$/, ' and $1')
}

export const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
