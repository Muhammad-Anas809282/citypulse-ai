import { create } from 'zustand'
import { cityData, type CitySnapshot } from '@/data/source'
import { useNotices } from './notices'
import { usePlatform } from './platform'

interface CityState extends CitySnapshot {
  status: 'idle' | 'loading' | 'ready' | 'error'
  load: () => Promise<void>
}

/** What the city measured, before departments added their road notices. */
let readings: CitySnapshot['signals'] = []
/** The zones the city started with. */
let firstZones: CitySnapshot['zones'] = []
const withNotices = () => [...readings, ...useNotices.getState().items]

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
      readings = city.signals
      firstZones = city.zones
      set({ ...city, zones: usePlatform.getState().zones ?? firstZones, signals: withNotices(), status: 'ready' })
    } catch {
      set({ status: 'error' })
    }
  },
}))

useNotices.subscribe(() => {
  if (useCity.getState().status === 'ready') useCity.setState({ signals: withNotices() })
})
usePlatform.subscribe((now, before) => {
  if (now.zones !== before.zones && useCity.getState().status === 'ready') useCity.setState({ zones: now.zones ?? firstZones })
})
