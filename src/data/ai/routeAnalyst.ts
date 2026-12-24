import { modeText } from '@/config/travel'
import { modeRules, type RouteReading, type TripPlan } from '@/domain/commute'
import { http } from '../live/http'
import { planToSend, readRouteWith } from './routeReading'

/** Simulated reading. Every sentence comes from the plan on screen, so new readings and reports change it. */
export const readRoute = (plan: TripPlan): RouteReading => readRouteWith(modeText, modeRules, plan)

export interface RouteAnalyst {
  read: (plan: TripPlan) => Promise<RouteReading>
}

/** Swap for a Gemini call that returns the same shape. */
const simulated: RouteAnalyst = {
  read: async (plan) => {
    await new Promise((resolve) => setTimeout(resolve, 700))
    return readRoute(plan)
  },
}

const onServer: RouteAnalyst = {
  read: async (plan) => (await http.post<{ reading: RouteReading }>('/ai/route-reading', planToSend(plan))).reading,
}
export const routeAnalyst: RouteAnalyst = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : simulated
