import type { Insight } from '@/domain/insight'
import { http } from '../live/http'
import { readCity, type InsightInput } from './cityReading'

export * from './cityReading'

export interface InsightService {
  read: (input: InsightInput) => Promise<Insight[]>
}

/** Swap for a Gemini call that returns the same shape. */
const simulated: InsightService = {
  read: async (input) => {
    await new Promise((resolve) => setTimeout(resolve, 900))
    return readCity(input)
  },
}
/** One answer for everybody. The server works it out from the whole city, so nothing has to be sent. */
const onServer: InsightService = {
  read: async () => (await http.get<{ insights: Insight[] }>('/ai/insights')).insights,
}
export const insightService: InsightService = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : simulated
