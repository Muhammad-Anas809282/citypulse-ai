import { modeRules, travelModes, type TravelMode, type Trip, type TripPlan } from '@/domain/commute'
import { createPlanner, type Planner, type RoadState } from '@/domain/routing'
import { openLines } from '@/domain/transit'
import { busLines } from './lines'
import { openRoads } from './network'

/** Runs beside the page, so the map stays smooth while thousands of roads are searched. */

export interface PlanRequest {
  id: number
  trip: Trip
  now: number
  brief: boolean
  /** Sent only when it has changed. */
  city?: RoadState
  /** The deepest water for each way of travelling, as administrators set it. */
  wade: Record<TravelMode, number>
}
export type PlanAnswer = { id: number; plan: TripPlan } | { id: number; problem: string }

let planner: Planner | null = null
let city: RoadState | null = null
let rules = modeRules

self.onmessage = ({ data }: MessageEvent<PlanRequest>) => {
  try {
    if (!planner) {
      const network = openRoads()
      planner = createPlanner(network, openLines(network, busLines))
    }
    const moved = travelModes.some((m) => rules[m].wadeCm !== data.wade[m])
    if (moved) rules = Object.fromEntries(travelModes.map((m) => [m, { ...modeRules[m], wadeCm: data.wade[m] }])) as typeof modeRules
    if (data.city) city = data.city
    // New limits make every price that was worked out before wrong.
    if (city && (data.city || moved)) planner.setCity(city, rules)
    self.postMessage({ id: data.id, plan: planner.plan(data.trip, data.now, { brief: data.brief }) } satisfies PlanAnswer)
  } catch (error) {
    self.postMessage({ id: data.id, problem: String(error) } satisfies PlanAnswer)
  }
}
