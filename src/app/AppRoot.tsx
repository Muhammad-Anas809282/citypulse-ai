import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { cityData } from '@/data/source'
import { watchSignIns } from '@/store/admin'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { usePlatform } from '@/store/platform'
import { useSession } from '@/store/session'
import { useTravel } from '@/store/travel'
import { watchCommutes } from './commuteWatch'
import { preloadOnIntent } from './screens'

/** Loads shared data once and listens for live updates, whichever screen opens first. */
export function AppRoot() {
  useEffect(() => {
    void usePlatform.getState().load()
    void useDirectory.getState().load()
    void useTravel.getState().load().then(() => useTravel.getState().forgetOlder(usePlatform.getState().settings.journeyDays))
    void useCommunity.getState().load().then(() => {
      // The saved session may point at an account that no longer exists in this browser.
      const { accountId, signOut } = useSession.getState()
      const { status, citizens, reports } = useCommunity.getState()
      reports.filter((r) => r.triage && (r.status === 'submitted' || r.status === 'under_review')).forEach((r) => cityData.resumeReview(r))
      if (status === 'ready' && accountId && !citizens.some((c) => c.id === accountId)) signOut()
      // Work orders are built from the reports, so they wait for them.
      if (status === 'ready') void useOperations.getState().load()
    })
    const stops = [cityData.subscribe(useCommunity.getState().receive), cityData.subscribe(useOperations.getState().receive), cityData.subscribe(usePlatform.getState().receive), watchCommutes(), watchSignIns(), preloadOnIntent()]
    return () => stops.forEach((stop) => stop())
  }, [])
  return <Outlet />
}
