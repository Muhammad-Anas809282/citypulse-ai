import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { cityData } from '@/data/source'
import type { RoadSignal } from '@/domain/city'
import { noteLoss, reasonOf, serverSide } from './keep'
import { toast } from './toast'

interface NoticesState {
  items: RoadSignal[]
  put: (notice: RoadSignal) => void
  remove: (id: string) => void
  clear: () => void
}

/**
 * Road notices put up by departments. The city store adds them to its readings, so the city map,
 * the route planner and commute alerts all follow. Each one comes down when its report is fixed.
 */
export const useNotices = create<NoticesState>()(
  persist(
    (set, get) => {
      const show = (id: string, notice?: RoadSignal) => set((s) => ({ items: [...s.items.filter((n) => n.id !== id), ...(notice ? [notice] : [])] }))
      /** Shows the change at once, then puts back what was there if the server refuses. */
      const change = (id: string, notice: RoadSignal | undefined, send: () => Promise<void>) => {
        const before = get().items.find((n) => n.id === id)
        show(id, notice)
        send().catch((error: unknown) => {
          show(id, before)
          noteLoss(error)
          toast.error('Drivers were not told', reasonOf(error, 'The road notice did not save. Check your connection and try again.'))
        })
      }
      return {
        items: [],
        put: (notice) => change(notice.id, notice, () => cityData.saveRoadNotice(notice)),
        remove: (id) => change(id, undefined, () => cityData.removeRoadNotice(id)),
        clear: () => set({ items: [] }),
      }
    },
    { ...serverSide, name: 'citypulse.notices' },
  ),
)

export const noticeIdFor = (reportId: string) => `notice-${reportId}`
