import { useMemo } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { TravelSnapshot } from '@/data/commutes'
import { cityData } from '@/data/source'
import { type ActiveJourney, type Commute, type CommuteCheck, type Journey, type Place } from '@/domain/commute'
import { isLive } from '@/lib/mode'
import { noteLoss, reasonOf } from './keep'
import { useSession, viewerIdOf } from './session'
import { toast } from './toast'

interface TravelState extends TravelSnapshot {
  status: 'idle' | 'ready' | 'error'
  /** Places looked up lately, newest first. Kept on this device only. */
  recents: Place[]
  /** The trip someone is on right now. */
  active: ActiveJourney | null
  /** When each commute last sent an alert. */
  alertedAt: Record<string, number>
  /** How each commute looks now. Worked out fresh on every visit. */
  checks: Record<string, CommuteCheck>
  load: () => Promise<void>
  reload: () => Promise<void>
  saveCommute: (commute: Commute) => void
  /** Returns a function that puts it back. */
  removeCommute: (id: string) => () => void
  setChecks: (checks: CommuteCheck[]) => void
  markAlerted: (commuteId: string, at: number) => void
  remember: (place: Place) => void
  startJourney: (journey: ActiveJourney) => void
  skip: (minutes: number) => void
  finishJourney: (minutes: number) => Journey | null
  cancelJourney: () => void
  /** Drops journeys past the age that administrators allow. */
  forgetOlder: (days: number) => void
  /** Forgets where someone has been. Returns a function that puts it back. */
  clearHistory: (citizenId: string) => () => void
}

const RECENTS = 6
const fresh = { recents: [], active: null, alertedAt: {}, checks: {} }

/** Saved commutes, journeys and the trip under way. */
export const useTravel = create<TravelState>()(
  persist(
    (set, get) => {
      /** Shows the change at once, then undoes it if the server refuses. */
      const commit = (undo: () => void, send: Promise<void>) => {
        send.catch((error: unknown) => {
          undo()
          noteLoss(error)
          toast.error('That did not save', reasonOf(error, 'Check your connection and try again.'))
        })
      }
      let turn = 0
      const fetchAll = async () => {
        const mine = ++turn
        try {
          const all = await cityData.loadTravel()
          // The server does not know about the trip under way, so in a live build it stays.
          if (mine === turn) set({ ...all, ...(!isLive && fresh), status: 'ready' })
        } catch {
          set({ status: 'error' })
        }
      }
      return {
        commutes: [],
        journeys: [],
        ...fresh,
        status: 'idle',
        load: async () => {
          if (get().status !== 'ready') await fetchAll()
        },
        reload: fetchAll,

        saveCommute: (commute) => {
          const before = get().commutes
          const known = before.some((c) => c.id === commute.id)
          set({ commutes: known ? before.map((c) => (c.id === commute.id ? commute : c)) : [...before, commute] })
          commit(() => set({ commutes: before }), cityData.saveCommute(commute))
        },
        removeCommute: (id) => {
          const index = get().commutes.findIndex((c) => c.id === id)
          const commute = get().commutes[index]
          const restore = () => set((s) => (commute && !s.commutes.some((c) => c.id === id) ? { commutes: s.commutes.toSpliced(index, 0, commute) } : s))
          set((s) => ({ commutes: s.commutes.filter((c) => c.id !== id) }))
          commit(restore, cityData.removeCommute(id))
          return () => {
            restore()
            if (commute) commit(() => undefined, cityData.saveCommute(commute))
          }
        },
        setChecks: (checks) => set((s) => ({ checks: { ...s.checks, ...Object.fromEntries(checks.map((c) => [c.commuteId, c])) } })),
        markAlerted: (commuteId, at) => set((s) => ({ alertedAt: { ...s.alertedAt, [commuteId]: at } })),
        remember: (place) => set((s) => (place.kind === 'me' ? s : { recents: [place, ...s.recents.filter((p) => p.id !== place.id)].slice(0, RECENTS) })),

        startJourney: (active) => set({ active }),
        skip: (minutes) => set((s) => (s.active ? { active: { ...s.active, skipped: s.active.skipped + minutes } } : s)),
        finishJourney: (minutes) => {
          const { active } = get()
          if (!active) return null
          const { trip, route } = active
          const journey: Journey = {
            id: crypto.randomUUID(), ownerId: active.ownerId, commuteId: active.commuteId, from: trip.from, to: trip.to, by: trip.by, startedAt: active.startedAt,
            minutes, expected: Math.round(route.minutes), usualWay: Math.round(active.usualWay), km: route.km, via: route.via, avoided: active.avoided,
          }
          set((s) => ({ active: null, journeys: [journey, ...s.journeys] }))
          commit(() => set((s) => ({ journeys: s.journeys.filter((j) => j.id !== journey.id) })), cityData.addJourney(journey))
          return journey
        },
        cancelJourney: () => set({ active: null }),
        forgetOlder: (days) => set((s) => ({ journeys: s.journeys.filter((j) => Date.now() - j.startedAt <= days * 86_400_000) })),
        clearHistory: (citizenId) => {
          const gone = get().journeys.filter((j) => j.ownerId === citizenId)
          const restore = () => set((s) => ({ journeys: [...s.journeys, ...gone.filter((g) => !s.journeys.some((j) => j.id === g.id))].sort((a, b) => b.startedAt - a.startedAt) }))
          set((s) => ({ journeys: s.journeys.filter((j) => j.ownerId !== citizenId) }))
          commit(restore, cityData.clearJourneys(citizenId))
          return () => {
            restore()
            for (const journey of gone) commit(() => undefined, cityData.addJourney(journey))
          }
        },
      }
    },
    {
      name: 'citypulse.travel',
      version: 1,
      // A live build keeps only the trip under way, and only for this tab: it says where someone is going.
      ...(isLive && { storage: createJSONStorage(() => window.sessionStorage) }),
      partialize: ({ commutes, journeys, recents, active, alertedAt, status }) => (isLive ? { recents, active } as never : { commutes, journeys, recents, active, alertedAt, status: status === 'ready' ? ('ready' as const) : ('idle' as const) }),
    },
  ),
)

/** The signed-in citizen's commutes. */
export function useCommutes(): Commute[] {
  const viewerId = useSession(viewerIdOf)
  const commutes = useTravel((s) => s.commutes)
  return useMemo(() => commutes.filter((c) => c.ownerId === viewerId), [commutes, viewerId])
}
export function useJourneys(): Journey[] {
  const viewerId = useSession(viewerIdOf)
  const journeys = useTravel((s) => s.journeys)
  return useMemo(() => journeys.filter((j) => j.ownerId === viewerId), [journeys, viewerId])
}
/** The trip under way, if it belongs to whoever is signed in. */
export function useActiveJourney(): ActiveJourney | null {
  const viewerId = useSession(viewerIdOf)
  const active = useTravel((s) => s.active)
  return active?.ownerId === viewerId ? active : null
}
