import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { LiveCity } from '@/data/live/socket'
import type { PlatformSnapshot } from '@/data/platform'
import { cityData } from '@/data/source'
import type { ModelRun } from '@/domain/intelligence'
import { applyRules, defaultRules, defaultSettings } from '@/domain/platform'
import type { CommunityEvent } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { here, serverSide } from './keep'

interface PlatformState extends PlatformSnapshot {
  status: 'idle' | 'ready' | 'error'
  /** Past AI readings. Loaded once per visit and never saved. */
  runs: ModelRun[]
  runsLoaded: boolean
  load: () => Promise<void>
  reload: () => Promise<void>
  loadRuns: () => Promise<void>
  receive: (event: CommunityEvent) => void
}

const empty: PlatformSnapshot = { flags: [], appeals: [], requests: [], staff: [], revoked: [], departments: [], owners: {}, zones: null, rules: defaultRules, settings: defaultSettings, audit: [] }

/**
 * Rules, settings and everything waiting for an administrator. Other stores read it, and it reads none of
 * them. Administrators change it through `src/store/admin.ts`, which checks who is asking and writes the log.
 */
export const usePlatform = create<PlatformState>()(
  persist(
    (set, get) => {
      let turn = 0
      const fetchAll = async () => {
        const mine = ++turn
        try {
          // Only an administrator has the whole of it. Everyone else gets the rules, the settings and their own appeals.
          const all = await (isLive && here.as !== 'admin' ? (cityData as LiveCity).loadOpenPlatform!(here.as === 'citizen') : cityData.loadPlatform())
          // An answer for whoever was here before comes too late.
          if (mine === turn) set({ ...all, status: 'ready' })
        } catch {
          // In a live build, the rules that are here are better than none.
          if (!isLive || get().status !== 'ready') set({ status: 'error' })
        }
      }
      return {
        ...empty,
        runs: [],
        runsLoaded: false,
        status: 'idle',
        load: async () => {
          if (get().status !== 'ready') await fetchAll()
        },
        reload: fetchAll,
        loadRuns: async () => {
          if (!get().runsLoaded) set({ runs: await cityData.loadModelRuns().catch(() => []), runsLoaded: true })
        },
        receive: (event) => {
          if (event.type !== 'flag' || (event.flag.by === 'ai' && !get().settings.readComments)) return
          set((s) => (s.flags.some((f) => f.id === event.flag.id) ? s : { flags: [...s.flags, event.flag] }))
        },
      }
    },
    {
      ...serverSide,
      name: 'citypulse.platform',
      version: 1,
      partialize: ({ load: _l, reload: _r, loadRuns: _lr, receive: _rc, runs: _runs, runsLoaded: _rl, status, ...saved }) => ({ ...saved, status: status === 'ready' ? ('ready' as const) : ('idle' as const) }),
      // Settings added later must not be missing from an older save.
      merge: (saved, current) => {
        const kept = (saved ?? {}) as Partial<PlatformState>
        return { ...current, ...kept, settings: { ...current.settings, ...kept.settings }, rules: { ...current.rules, ...kept.rules } }
      },
    },
  ),
)

applyRules(usePlatform.getState().rules)
usePlatform.subscribe((now, before) => {
  if (now.rules !== before.rules) applyRules(now.rules)
})
