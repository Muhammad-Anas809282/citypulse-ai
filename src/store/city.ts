import { create } from 'zustand'
import { cityData, type CitySnapshot } from '@/data/source'
import type { RoadSignal } from '@/domain/city'
import { isLive } from '@/lib/mode'
import { noticeIdFor, useNotices } from './notices'
import { usePlatform } from './platform'

interface CityState extends CitySnapshot {
  status: 'idle' | 'loading' | 'ready' | 'error'
  load: () => Promise<void>
  /** Loads again quietly, if anything here has been looked at. */
  refresh: () => Promise<void>
}

/** What the city measured, before departments added their road notices. */
let readings: CitySnapshot['signals'] = []
/** The zones the city started with. */
let firstZones: CitySnapshot['zones'] = []
const withNotices = () => [...readings, ...useNotices.getState().items]
/** A server sends every department's road notices among its readings. They live in their own store, where a desk can change them. */
const isNotice = (s: CitySnapshot['signals'][number]): s is RoadSignal => s.kind === 'road' && s.reportIds.some((id) => s.id === noticeIdFor(id))
function keep(city: CitySnapshot) {
  readings = isLive ? city.signals.filter((s) => !isNotice(s)) : city.signals
  firstZones = city.zones
  if (isLive) useNotices.setState({ items: city.signals.filter(isNotice) })
}

/** Districts, zones and live readings. Not saved in the browser, because old readings are worse than none. */
export const useCity = create<CityState>()((set, get) => ({
  districts: [],
  zones: [],
  signals: [],
  pulseHistory: [],
  status: 'idle',
  load: async () => {
    if (get().status === 'loading' || get().status === 'ready') return
    set({ status: 'loading' })
    try {
      const city = await cityData.loadCity()
      keep(city)
      set({ ...city, zones: usePlatform.getState().zones ?? firstZones, signals: withNotices(), status: 'ready' })
    } catch {
      set({ status: 'error' })
    }
  },
  refresh: async () => {
    if (get().status !== 'ready') return
    const city = await cityData.loadCity().catch(() => null)
    if (!city) return
    keep(city)
    set({ ...city, zones: usePlatform.getState().zones ?? firstZones, signals: withNotices() })
  },
}))

useNotices.subscribe(() => {
  if (useCity.getState().status === 'ready') useCity.setState({ signals: withNotices() })
})
usePlatform.subscribe((now, before) => {
  if (now.zones !== before.zones && useCity.getState().status === 'ready') useCity.setState({ zones: now.zones ?? firstZones })
})
