import { modeRules, travelModes, type TravelMode, type Trip, type TripPlan } from '@/domain/commute'
import type { RoadState } from '@/domain/routing'
import type { PlanAnswer, PlanRequest } from './worker'

/** The door to route planning. A routing API that returns a TripPlan can take this one's place. */
export interface RouteService {
  plan: (trip: Trip, city: RoadState, options?: { brief?: boolean }) => Promise<TripPlan>
}

function createLocalRoutes(): RouteService {
  let worker: Worker | null = null
  let sent: RoadState | null = null
  let count = 0
  const waiting = new Map<number, { done: (plan: TripPlan) => void; fail: (error: Error) => void }>()
  /** The next request starts a fresh worker. */
  const giveUp = (reason: string) => {
    worker?.terminate()
    worker = null
    sent = null
    for (const { fail } of waiting.values()) fail(new Error(reason))
    waiting.clear()
  }
  const open = () => {
    const made = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    made.onmessage = ({ data }: MessageEvent<PlanAnswer>) => {
      const own = waiting.get(data.id)
      waiting.delete(data.id)
      if ('plan' in data) own?.done(data.plan)
      else own?.fail(new Error(data.problem))
    }
    made.onerror = (e) => giveUp(e.message || 'The planner stopped')
    return made
  }
  return {
    plan: (trip, city, { brief = false } = {}) =>
      new Promise((done, fail) => {
        worker ??= open()
        const id = ++count
        waiting.set(id, { done, fail })
        const wade = Object.fromEntries(travelModes.map((m) => [m, modeRules[m].wadeCm])) as Record<TravelMode, number>
        worker.postMessage({ id, trip, now: Date.now(), brief, wade, ...(sent !== city && { city }) } satisfies PlanRequest)
        sent = city
      }),
  }
}

export const routeService: RouteService = createLocalRoutes()
