import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { routeAnalyst } from '@/data/ai/routeAnalyst'
import { routeService } from '@/data/routing/service'
import { tripProblem, type Commute, type LeaveIn, type Place, type RouteReading, type TravelMode, type Trip, type TripPlan } from '@/domain/commute'
import { distance } from '@/domain/geo'
import type { RoadState } from '@/domain/routing'

interface TripDraft {
  from: Place | null
  to: Place | null
  by: TravelMode
  leaveIn: LeaveIn
  /** The saved commute this trip came from. */
  commuteId: string | null
}

interface TripState extends TripDraft {
  status: 'idle' | 'planning' | 'ready' | 'error'
  plan: TripPlan | null
  /** The route on show. Null means the recommended one. */
  chosen: string | null
  reading: RouteReading | null
  change: (changes: Partial<TripDraft>) => void
  swap: () => void
  openCommute: (commute: Commute, leaveIn?: LeaveIn) => void
  choose: (routeId: string) => void
  clear: () => void
  /** Plans the current trip again, for this state of the city. */
  replan: (city: RoadState) => Promise<void>
}

const blank: TripDraft = { from: null, to: null, by: 'car', leaveIn: 0, commuteId: null }
const noAnswer = { status: 'idle' as const, plan: null, chosen: null, reading: null }

export const tripOf = ({ from, to, by, leaveIn }: TripDraft): Trip | null => (from && to && !tripProblem(from, to, distance(from.position, to.position)) ? { from, to, by, leaveIn } : null)

let latest = 0

/** The trip being planned. Kept for this browser tab only, because it says where someone is going. */
export const useTrip = create<TripState>()(
  persist(
    (set, get) => ({
      ...blank,
      ...noAnswer,
      change: (changes) => set((s) => {
        const next = { ...s, ...changes }
        const moved = 'from' in changes || 'to' in changes
        // New ends make the old answer wrong. A new method or time only makes it old, so it stays until the next one lands.
        return { ...changes, ...(moved && { commuteId: changes.commuteId ?? null }), ...(moved || !tripOf(next) ? noAnswer : { chosen: null }) }
      }),
      swap: () => set(({ from, to }) => ({ from: to, to: from, commuteId: null, ...noAnswer })),
      openCommute: ({ id, from, to, by }, leaveIn = 0) => set({ from, to, by, leaveIn, commuteId: id, ...noAnswer }),
      choose: (chosen) => set({ chosen }),
      clear: () => {
        latest++
        set({ ...blank, ...noAnswer })
      },
      replan: async (city) => {
        const trip = tripOf(get())
        const turn = ++latest
        if (!trip) return
        set({ status: 'planning', reading: null })
        try {
          const plan = await routeService.plan(trip, city)
          if (turn !== latest) return
          set({ plan, status: 'ready' })
          const reading = await routeAnalyst.read(plan)
          if (turn === latest) set({ reading })
        } catch {
          if (turn === latest) set({ status: 'error' })
        }
      },
    }),
    {
      name: 'citypulse.trip',
      storage: createJSONStorage(() => window.sessionStorage),
      partialize: ({ from, to, by, leaveIn, commuteId }) => ({ from, to, by, leaveIn, commuteId }),
    },
  ),
)
