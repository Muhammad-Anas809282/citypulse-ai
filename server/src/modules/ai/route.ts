import { z } from 'zod'
import { readRouteWith, type Words } from '@/data/ai/routeReading'
import type { AnsweredBy } from '@/data/ai/reportReading'
import { travelModes, type RouteReading, type TravelMode, type TripPlan } from '@/domain/commute'
import { severityOrder } from '@/domain/report'
import type { Severity } from '@/domain/types'
import type { Deps } from '../../core/deps'
import { currentPlatform, travelRules } from '../../core/platform'
import { reworded } from './readings'

/** As in `src/config/travel.ts`, which also holds icons and cannot be loaded here. A test compares the two. */
export const travelWords: Words = {
  car: { label: 'Car', by: 'by car', tooDeep: 'too deep for a car' },
  motorbike: { label: 'Motorbike', by: 'by motorbike', tooDeep: 'too deep for a motorbike' },
  rickshaw: { label: 'Rickshaw', by: 'by rickshaw', tooDeep: 'too deep for a rickshaw' },
  bus: { label: 'Bus', by: 'by bus', tooDeep: 'too deep for a bus' },
  walk: { label: 'Walk', by: 'on foot', tooDeep: 'too deep to walk through' },
}

const By = z.enum(travelModes as [TravelMode, ...TravelMode[]])
const Level = z.enum(severityOrder as [Severity, ...Severity[]])
const Hours = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
const Minutes = z.number().min(0).max(3000)
const Hazard = z.strictObject({ id: z.string().max(100), kind: z.enum(['water', 'traffic', 'road', 'report']), level: Level, title: z.string().max(160), atMinute: Minutes, adds: Minutes, depthCm: z.number().min(0).max(1000).optional(), blocks: z.boolean() })
const Route = z
  .strictObject({ id: z.string().max(200), minutes: Minutes, km: z.number().min(0).max(300), via: z.array(z.string().max(120)).max(20), passable: z.boolean(), tags: z.array(z.enum(['recommended', 'fastest', 'calmest', 'shortest', 'usual'])).max(5), hazards: z.array(Hazard).max(60) })
  .refine((r) => r.passable || r.hazards.some((h) => h.blocks), 'Say what is in the way.')
/** What the advice needs of a plan, and no more: no lines, no turns, and not where the person starts or goes. */
export const PlanSent = z.strictObject({
  trip: z.strictObject({ by: By, leaveIn: Hours }),
  routes: z.array(Route).max(6),
  usualMinutes: Minutes,
  leave: z.array(z.strictObject({ hours: Hours, minutes: Minutes, passable: z.boolean(), level: Level.nullable(), because: z.string().max(160).nullable() })).max(4),
  modes: z.partialRecord(By, z.strictObject({ minutes: Minutes, passable: z.boolean() }).nullable()),
})

/**
 * Advice on a trip. The rules decide it with the water limits in force. A model may only find better words for the first
 * sentences, and never when there is no safe way: that warning stays as it was written.
 */
export async function routeAdvice(deps: Deps, sent: z.output<typeof PlanSent>, better: () => Promise<boolean>): Promise<{ reading: RouteReading; source: AnsweredBy }> {
  // The parts that are missing are the ones `planToSend` leaves out, because the rules never look at them.
  const plan = sent as unknown as TripPlan
  const reading = readRouteWith(travelWords, travelRules((await currentPlatform(deps)).rules), plan)
  if (!plan.routes[0]?.passable || !(await better())) return { reading, source: 'rules' }
  const { items: [said], source } = await reworded(deps, 'route', [{ id: 'advice', title: reading.title, body: reading.body }])
  return { reading: { ...reading, title: said!.title, body: said!.body }, source }
}
