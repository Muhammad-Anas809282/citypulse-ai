import { useEffect } from 'react'
import { activeSignals, type CitySignal } from '@/domain/city'
import { isHeld, isOpen } from '@/domain/community'
import type { RoadState } from '@/domain/routing'
import type { Report } from '@/domain/types'
import { useCity } from './city'
import { useCommunity } from './community'

let last: { signals: CitySignal[]; reports: Report[]; roads: RoadState } | null = null

/** What journeys need to know about the city. The same answer comes back until something really changes. */
function roadsFrom(signals: CitySignal[], reports: Report[]): RoadState {
  if (last?.signals === signals && last.reports === reports) return last.roads
  const next: RoadState = {
    signals: activeSignals(signals, reports).filter((s) => s.kind === 'flood' || s.kind === 'traffic' || s.kind === 'road'),
    reports: reports.filter((r) => isOpen(r) && !isHeld(r)).map(({ id, title, category, severity, status, position }) => ({ id, title, category, severity, status, position })),
  }
  // A new comment or confirmation makes a new list of reports, but moves nothing on the road.
  const same = last && JSON.stringify(last.roads) === JSON.stringify(next)
  last = { signals, reports, roads: same ? last!.roads : next }
  return last.roads
}

export function roadsNow(): RoadState | null {
  const city = useCity.getState()
  const community = useCommunity.getState()
  return city.status === 'ready' && community.status === 'ready' ? roadsFrom(city.signals, community.reports) : null
}

/** Live road conditions, or null while they load. */
export function useRoads(): RoadState | null {
  const { status, signals, load } = useCity()
  const community = useCommunity((s) => s.status)
  const reports = useCommunity((s) => s.reports)
  useEffect(() => {
    void load()
  }, [load])
  return status === 'ready' && community === 'ready' ? roadsFrom(signals, reports) : null
}
