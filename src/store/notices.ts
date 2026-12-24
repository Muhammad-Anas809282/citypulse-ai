import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { RoadSignal } from '@/domain/city'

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
    (set) => ({
      items: [],
      put: (notice) => set((s) => ({ items: [...s.items.filter((n) => n.id !== notice.id), notice] })),
      remove: (id) => set((s) => ({ items: s.items.filter((n) => n.id !== id) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'citypulse.notices' },
  ),
)

export const noticeIdFor = (reportId: string) => `notice-${reportId}`
