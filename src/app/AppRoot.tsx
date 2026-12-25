import { RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Landed } from '@/boot/landed'
import { PageFallback } from '@/components/shell/ScreenFallback'
import { Button, Card, EmptyState } from '@/components/ui'
import type { LiveCity } from '@/data/live/socket'
import { cityData } from '@/data/source'
import { watchSignIns } from '@/store/admin'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { arrive, startLive, useArrival } from '@/store/live'
import { useOperations } from '@/store/operations'
import { usePlatform } from '@/store/platform'
import { useSession } from '@/store/session'
import { useTravel } from '@/store/travel'
import { watchCommutes } from './commuteWatch'
import { preloadOnIntent } from './screens'

/** Loads shared data once and listens for live updates, whichever screen opens first. */
export function AppRoot() {
  useEffect(() => {
    if (import.meta.env.VITE_DATA_MODE === 'live') {
      // The server watches commutes and writes the log of who came and went.
      const stops = [startLive(), preloadOnIntent()]
      return () => stops.forEach((stop) => stop())
    }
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
  return import.meta.env.VITE_DATA_MODE === 'live' ? <LiveScreens /> : <Outlet />
}

/** Screens that belong to somebody. The public pages never wait for the server. */
const guarded = /^\/(home|citizen|department|admin|onboarding|sign-in|staff\/sign-in)(\/|$)/
const reportIn = (path: string) => /\/(KHI-\d+)(?:\/|$)/.exec(path)?.[1] ?? null

/** In a live build, who is here comes from the server. Until it has said so, sending anyone to the sign-in page would be a guess. */
function LiveScreens() {
  const { pathname } = useLocation()
  const { status } = useArrival()
  const open = reportIn(pathname)
  useEffect(() => {
    // Asked for by name: comments go only to people who are reading that report.
    (cityData as LiveCity).watch?.(open)
  }, [open])
  if (status === 'known' || !guarded.test(pathname)) return <Outlet />
  if (status === 'asking') return <PageFallback />
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg place-items-center p-4">
      <Landed />
      <Card className="w-full">
        <EmptyState heading="h1" icon={RefreshCw} title="The platform did not answer" action={<Button onClick={() => void arrive()}>Try again</Button>}>
          Check your connection, then try again.
        </EmptyState>
      </Card>
    </main>
  )
}
